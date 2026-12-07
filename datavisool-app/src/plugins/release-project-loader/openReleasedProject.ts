/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {DesignerProjectInput, DesignerProjectLoadOptions} from '@datavisool/sdk/plugin/contracts/projectLoading';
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
    const response = await request.post<{name: string; dataJson: string}>(
        '/api/release/getReleaseData', referenced ? {id} : {id, password}, {auth: 'anonymous', signal},
    );
    if (signal.aborted) return null;
    if (!response) {
        if (referenced) throw new Error('未获取到引用的发布项目数据');
        return null;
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
        releasePassword: password,
        dataAccess: {
            getCommonApi: commonApiId => request.post('/api/release/getCommonApi', {
                releaseId: id, commonApiId, password,
            }, {auth: 'anonymous'}),
            executeDatabase: ({runtimeDataSourceId, readVariables}) => request.post('/api/release/executeDatabase', {
                releaseId: id, runtimeDataSourceId, variables: readVariables(), password,
            }, {auth: 'anonymous'}),
        },
    };
}
