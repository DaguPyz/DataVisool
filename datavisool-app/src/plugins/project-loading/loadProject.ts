/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {
    DesignerProjectInput, DesignerProjectLoadingStrategy, ProjectLoadBinding, ProjectLoadTarget,
} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {DesignerMode} from '@datavisool/sdk/types';
import {BaseApi} from '@/api/engineering/BaseApi.ts';
import AssetUrlUtil from '@/util/AssetUrlUtil.ts';

type Resources = DesignerProjectInput['bundledResources'];

function loadFonts(request: BackendRequestService, target: ProjectLoadTarget, resources: Resources, signal: AbortSignal) {
    if (resources) {
        target.installFonts(resources.fonts, false);
        return;
    }
    void request.get<{name: string; url: string}[]>('/api/font/list', {signal}).then(fonts => {
        if (signal.aborted) return;
        if (fonts) target.installFonts(fonts, true);
        else console.warn('获取服务器字体失败');
    }).catch(error => {
        if (!signal.aborted) console.error('获取服务器字体失败', error);
    });
}

async function loadScripts(request: BackendRequestService, target: ProjectLoadTarget, resources: Resources, id: string, signal: AbortSignal) {
    if (resources) {
        await Promise.all(resources.scripts.map(url => target.appendDynamicScript(url)));
        return;
    }
    try {
        const scripts = await request.get<({url: string} | null)[]>(`/api/dynamicScript/list?projectId=${id}`, {signal});
        if (signal.aborted) return;
        if (!Array.isArray(scripts)) {
            console.warn('获取动态脚本列表失败');
            return;
        }
        await Promise.all(scripts.map(script => script?.url && target.appendDynamicScript(script.url)));
    } catch (error) {
        if (!signal.aborted) console.error('动态脚本加载请求失败', error);
    }
}

async function loadRemoteComponents(request: BackendRequestService, target: ProjectLoadTarget, resources: Resources, signal: AbortSignal) {
    if (resources) {
        await Promise.all(resources.components.map(url => target.installRemoteComponent(AssetUrlUtil.toLoadableUrl(url))));
        return;
    }
    const components = await new BaseApi(request).getAllRemoteComponents({signal});
    if (signal.aborted) return;
    const results = await Promise.allSettled(components.map(({url, documentInfo}) => target.installRemoteComponent(url, documentInfo)));
    if (signal.aborted) return;
    results.forEach((result, index) => {
        if (result.status === 'rejected') console.warn('加载远程组件失败', components[index].url, result.reason);
    });
}

export function bindProjectLoader(
    strategy: DesignerProjectLoadingStrategy, request: BackendRequestService,
    ensureRegistered: () => void, activeLoads: Set<() => void>,
): ProjectLoadBinding {
    return {
        mode: strategy.mode,
        componentData: strategy.componentData,
        open(id, options) {
            ensureRegistered();
            return strategy.open(id, options);
        },
        createLoad(target) {
            ensureRegistered();
            let controller: AbortController | undefined;
            const cancel = () => {
                activeLoads.delete(cancel);
                const previous = controller;
                controller = undefined;
                try { previous?.abort(); } finally { target.release(); }
            };
            return {
                cancel,
                async load(id, options) {
                    ensureRegistered();
                    if (controller) cancel();
                    controller = new AbortController();
                    activeLoads.add(cancel);
                    const {signal} = controller;
                    target.begin(signal);
                    const input = await strategy.open(id, {...options, signal});
                    if (signal.aborted || !input) return;
                    const resources = input.bundledResources;
                    loadFonts(request, target, resources, signal);
                    if (signal.aborted) return;
                    await loadScripts(request, target, resources, id, signal);
                    if (signal.aborted) return;
                    await loadRemoteComponents(request, target, resources, signal);
                    if (signal.aborted) return;
                    target.scanComponents();
                    if (signal.aborted) return;
                    await target.scanBPController();
                    if (signal.aborted) return;
                    const project = await input.readProject();
                    if (signal.aborted) return;
                    if (!project || (!project.data && strategy.mode === DesignerMode.EDIT && !options.referenced))
                        throw new Error('未加载到项目数据');
                    await target.installProject(project, input.dataAccess);
                    if (signal.aborted) return;
                    if (!options.referenced) target.activateProject(id, input.releasePassword);
                    if (!signal.aborted) target.notifyLoaded();
                },
            };
        },
    };
}
