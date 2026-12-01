/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {BlueprintRuntimeService} from '@datavisool/sdk/plugin/contracts/blueprintRuntime';
import type {
    DesignerProjectInput, DesignerProjectLoadingStrategy, ProjectLoadBinding, ProjectLoadTarget,
} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {DesignerMode} from '@datavisool/sdk/types';
import {BaseApi} from '@/api/engineering/BaseApi.ts';
import AssetUrlUtil from '@/util/AssetUrlUtil.ts';
import ProjectBrowserResources, {getRemoteScriptId} from './ProjectBrowserResources.ts';

type Resources = DesignerProjectInput['bundledResources'];

function loadFonts(
    request: BackendRequestService, browser: ProjectBrowserResources, resources: Resources, signal: AbortSignal,
    updateEditorFonts?: ProjectLoadTarget['setEditorFontNames'],
) {
    if (resources) {
        browser.installFonts(resources.fonts);
        return;
    }
    void request.get<{name: string; url: string}[]>('/api/font/list', {signal}).then(fonts => {
        if (signal.aborted) return;
        if (fonts) {
            browser.installFonts(fonts);
            updateEditorFonts?.(fonts.map(({name}) => name));
        }
        else console.warn('获取服务器字体失败');
    }).catch(error => {
        if (!signal.aborted) console.error('获取服务器字体失败', error);
    });
}

async function loadScripts(request: BackendRequestService, browser: ProjectBrowserResources, resources: Resources, id: string, signal: AbortSignal) {
    if (resources) {
        await Promise.all(resources.scripts.map(url => browser.appendDynamicScript(url)));
        return;
    }
    try {
        const scripts = await request.get<({url: string} | null)[]>(`/api/dynamicScript/list?projectId=${id}`, {signal});
        if (signal.aborted) return;
        if (!Array.isArray(scripts)) {
            console.warn('获取动态脚本列表失败');
            return;
        }
        await Promise.all(scripts.map(script => script?.url && browser.appendDynamicScript(script.url)));
    } catch (error) {
        if (!signal.aborted) console.error('动态脚本加载请求失败', error);
    }
}

async function loadRemoteComponents(
    request: BackendRequestService, browser: ProjectBrowserResources, target: ProjectLoadTarget, resources: Resources, signal: AbortSignal,
) {
    if (resources) {
        await Promise.all(resources.components.map(path => {
            const url = AssetUrlUtil.toLoadableUrl(path);
            return browser.loadRemoteComponent({id: getRemoteScriptId(url), url}, target);
        }));
        return;
    }
    const components = await new BaseApi(request).getAllRemoteComponents({signal});
    if (signal.aborted) return;
    const results = await Promise.allSettled(components.map(({url, documentInfo}) =>
        browser.loadRemoteComponent({id: getRemoteScriptId(url), url, documentInfo}, target)));
    if (signal.aborted) return;
    results.forEach((result, index) => {
        if (result.status === 'rejected') console.warn('加载远程组件失败', components[index].url, result.reason);
    });
}

export function bindProjectLoader(
    strategy: DesignerProjectLoadingStrategy, request: BackendRequestService,
    blueprintRuntime: Pick<BlueprintRuntimeService, 'prepareNodes'>, ensureRegistered: () => void, activeLoads: Set<() => void>,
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
            let activeLoad: {controller: AbortController; browser: ProjectBrowserResources} | undefined;
            const cancel = () => {
                if (!activeLoad) return;
                const {controller, browser} = activeLoad;
                activeLoad = undefined;
                activeLoads.delete(cancel);
                controller.abort();
                try { browser.dispose(); } finally { target.release(); }
            };
            return {
                cancel,
                async load(id, options) {
                    ensureRegistered();
                    cancel();
                    const controller = new AbortController();
                    const {signal} = controller;
                    const browser = new ProjectBrowserResources(signal);
                    activeLoad = {controller, browser};
                    activeLoads.add(cancel);
                    try {
                        target.begin();
                        const input = await strategy.open(id, {...options, signal});
                        if (signal.aborted) return;
                        if (!input) {
                            cancel();
                            return;
                        }
                        const resources = input.bundledResources;
                        const isEditor = strategy.mode === DesignerMode.EDIT && !options.referenced;
                        loadFonts(request, browser, resources, signal,
                            isEditor ? names => target.setEditorFontNames(names) : undefined);
                        await loadScripts(request, browser, resources, id, signal);
                        if (signal.aborted) return;
                        await loadRemoteComponents(request, browser, target, resources, signal);
                        if (signal.aborted) return;
                        const {builtinProjectComponents} = await import('./builtinProjectComponents.ts');
                        if (signal.aborted) return;
                        for (const definition of builtinProjectComponents) target.registerBuiltinComponent(definition);
                        if (!isEditor) await blueprintRuntime.prepareNodes();
                        if (signal.aborted) return;
                        const project = await input.readProject();
                        if (signal.aborted) return;
                        if (!project || (!project.data && isEditor)) throw new Error('未加载到项目数据');
                        await target.installProject(project, input.dataAccess);
                        if (signal.aborted) return;
                        if (!options.referenced) target.activateProject(id, input.releasePassword);
                        if (!signal.aborted) target.notifyLoaded();
                    } catch (error) {
                        if (signal.aborted) return;
                        try { cancel(); } catch (cleanupError) {
                            throw new AggregateError([error, cleanupError], '加载项目失败且资源清理失败');
                        }
                        throw error;
                    }
                },
            };
        },
    };
}
