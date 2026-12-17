/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {DesignerProjectInput, DesignerProjectLoadOptions, ReleaseScope} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {HybridCryptoUtil} from '@/util/HybridCryptoUtil.ts';
import ProjectDataCodecUtil from '@/util/ProjectDataCodecUtil.ts';

interface ReleaseBundle {
    projectJson: string;
    fonts?: {name: string; value: string}[] | null;
    dynamicScripts?: {value: string}[] | null;
    components?: {value: string}[] | null;
}

function publishedResourcePath(value: string): string {
    // Older release snapshots store site-root static files without the leading slash.
    return /^static\//.test(value) ? `/${value}` : value;
}

export async function openReleasedProject(
    request: BackendRequestService,
    id: string,
    options: DesignerProjectLoadOptions,
): Promise<DesignerProjectInput | null> {
    const {signal, referenced} = options;
    const password = options.password ? await HybridCryptoUtil.encryptRequest(options.password, request, signal) : null;
    if (signal.aborted) return null;
    const response = await request.post<{name: string; dataJson: string} & ReleaseScope>(
        '/api/release/getReleaseData', referenced ? {id, ...options.releaseScope} : {id, password}, {auth: 'anonymous', signal},
    );
    if (signal.aborted) return null;
    if (!response) {
        if (referenced) throw new Error('未获取到引用的发布项目数据');
        return null;
    }
    const scope = {mainReleaseId: response.mainReleaseId, contentRevision: response.contentRevision};
    if (options.releaseScope && (options.releaseScope.mainReleaseId !== scope.mainReleaseId
        || options.releaseScope.contentRevision !== scope.contentRevision)) throw new Error('发布已更新，请刷新页面');
    if (!referenced && scope.mainReleaseId && options.onAccessExpired) {
        // One timer per root, shared by all nested screens. Cancelling this load stops renewal.
        let timer: number;
        const renew = async () => {
            const active = await request.post<boolean>('/api/release/access/renew', scope, {
                auth: 'anonymous', suppressErrorMessage: true, signal,
            }).catch(() => null);
            if (signal.aborted) return;
            if (!active) options.onAccessExpired?.();
            else timer = window.setTimeout(renew, 10 * 60 * 1000);
        };
        timer = window.setTimeout(renew, 10 * 60 * 1000);
        signal.addEventListener('abort', () => window.clearTimeout(timer), {once: true});
    }
    const bundle: ReleaseBundle = JSON.parse(response.dataJson);
    const scripts = bundle.dynamicScripts ?? [];
    if (!Array.isArray(scripts)) throw new Error('发布项目的动态脚本配置无效');
    return {
        readProject: () => ({
            id, name: response.name, data: JSON.parse(ProjectDataCodecUtil.decompressIfNeeded(bundle.projectJson)),
        }),
        bundledResources: {
            fonts: (bundle.fonts ?? []).map(({name, value}) => ({name, url: publishedResourcePath(value)})),
            scripts: scripts.map(({value}) => publishedResourcePath(value)),
            components: (bundle.components ?? []).map(({value}) => publishedResourcePath(value)),
        },
        dataAccess: {
            releaseScope: scope,
            getCommonApi: commonApiId => request.post('/api/release/getCommonApi', {
                releaseId: id, commonApiId, ...scope,
            }, {auth: 'anonymous'}),
            executeDatabase: ({runtimeDataSourceId, readVariables}) => request.post('/api/release/executeDatabase', {
                releaseId: id, runtimeDataSourceId, variables: readVariables(), ...scope,
            }, {auth: 'anonymous'}),
        },
    };
}
