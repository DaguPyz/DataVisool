/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import {agentToolsKey} from '@datavisool/sdk/plugin/contracts/agent';
import {catalogTools} from './agent/catalogTools.ts';
import {blueprintRuntimeKey} from '@datavisool/sdk/plugin/contracts/blueprintRuntime';
import {dataSourcesKey} from '@datavisool/sdk/plugin/contracts/dataSources';
import {designerRuntimeKey, type DesignerEditingWorkspace, type DesignerWorkspaceIdentity} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {designerCatalogKey, designerCatalogChangedKey, type DesignerCatalog} from '@datavisool/sdk/plugin/contracts/designerCatalog';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';
import type {HostConfigPanels} from '@datavisool/sdk/host';
import {registerHostConfigPanels as registerSdkHostConfigPanels} from '@datavisool/sdk/host';
import {DesignerMode} from '@datavisool/sdk/types';
import {designerProjectHostKey, type DesignerProjectEditOptions, type ProjectLoadBinding} from '@datavisool/sdk/plugin/contracts/projectLoading';
import type DesignerProjectView from './internal/designer/loader/DesignerProjectView.ts';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';

function sameWorkspace(left: DesignerWorkspaceIdentity | undefined, right: DesignerWorkspaceIdentity): boolean {
    return Boolean(left && left.rootId === right.rootId && left.activeId === right.activeId
        && left.nested === right.nested
        && JSON.stringify(left.loopPath ?? []) === JSON.stringify(right.loopPath ?? []));
}

function createAbortError(): Error {
    return Object.assign(new Error('Designer runtime is no longer active'), {name: 'AbortError'});
}

/** 提供画布、组件目录和编辑场景。 */
export function createDesignerRuntimePlugin(): Plugin {
    return {
        id: 'designer-runtime',
        name: '设计器运行时',
        description: '为编辑器和播放场景组装设计器，并管理组件及图层渲染器的注册。',
        logo: {type: 'icon', name: 'IconMonitor'},
        category: 'service',
        version: '0.1.0',
        requires: [backendRequestKey, globalMessageKey, blueprintRuntimeKey, dataSourcesKey, i18nKey],
        runtimeRequires: [agentToolsKey],
        provides: [designerRuntimeKey, designerCatalogKey, designerProjectHostKey, designerLayerRenderersKey],
        async activate(context) {
            const {default: DesignerRuntimeContext} = await import('./internal/DesignerRuntimeContext.ts');
            const editingWorkspaces = new Map<DesignerEditingWorkspace, DesignerProjectView>();
            const aiRendererDisposers = new Set<() => void>();
            let catalog: Promise<DesignerCatalog> | undefined;
            const hostPanelDisposers = new Set<() => void>();
            let generation = 0;
            let active = true;
            let paused = false;
            let catalogChangePending = false;
            const catalogChanged = () => {
                if (catalogChangePending) return;
                catalogChangePending = true;
                queueMicrotask(() => {
                    catalogChangePending = false;
                    if (!active || paused) return;
                    void context.emit(designerCatalogChangedKey, undefined).catch(error => console.error('通知组件目录变化失败', error));
                });
            };
            const runtimeContext = new DesignerRuntimeContext(
                context.get(blueprintRuntimeKey), context.get(globalMessageKey), context.get(backendRequestKey), catalogChanged, context.get(dataSourcesKey),
            );
            const ensureActive = () => {
                if (!active)
                    throw createAbortError();
            };
            const registerHostPanels = (panels: Partial<HostConfigPanels>) => {
                ensureActive();
                if (paused) throw createAbortError();
                const unregisterPanels = registerSdkHostConfigPanels(panels);
                let registered = true;
                const unregister = () => {
                    if (!registered) return;
                    registered = false;
                    hostPanelDisposers.delete(unregister);
                    unregisterPanels();
                };
                hostPanelDisposers.add(unregister);
                return unregister;
            };
            const prepareCatalog = () => {
                if (!active || paused) return Promise.reject(createAbortError());
                const requestGeneration = generation;
                catalog ??= import('./catalog.ts').then(({createDesignerCatalog}) => {
                    if (!active || paused || generation !== requestGeneration) throw createAbortError();
                    return createDesignerCatalog(runtimeContext.registry);
                }).catch(error => {
                    if (generation === requestGeneration) catalog = undefined;
                    throw error;
                });
                return catalog;
            };
            context.provide(designerLayerRenderersKey, {
                register(renderer) {
                    ensureActive();
                    if (paused) throw createAbortError();
                    return runtimeContext.registry.registerLayerRenderer(renderer);
                },
                registerComponent(component) {
                    ensureActive();
                    if (paused) throw createAbortError();
                    const unregister = runtimeContext.registry.registerComponent(component);
                    const {compKey} = component.definition.getBaseInfo();
                    return () => {
                        for (const [workspace, view] of editingWorkspaces) {
                            const managerStack = view.navigation?.managerStack ?? [];
                            const path = workspace.read()?.loopPath;
                            if (!path?.length) continue;
                            const firstParent = managerStack.length - path.length - 1;
                            const firstRemoved = path.findIndex((id, index) =>
                                managerStack[firstParent + index]?.layerManager.layerConfigs[id]?.type === compKey);
                            if (firstRemoved < 0) continue;
                            while ((workspace.read()?.loopPath?.length ?? 0) > firstRemoved && workspace.leaveLoopContainer()) {
                                // Commit nested edits back to the owning layer before unmounting its renderer.
                            }
                        }
                        unregister();
                    };
                },
                registerReactComponent(component) {
                    ensureActive();
                    if (paused) throw createAbortError();
                    return runtimeContext.registry.registerReactComponent(component);
                },
            }, {register: 'cleanup', registerComponent: 'cleanup', registerReactComponent: 'asyncCleanup'});
            const prepareProject = async (binding: ProjectLoadBinding, options?: DesignerProjectEditOptions) => {
                const ensureReady = () => {
                    if (!active || paused) throw createAbortError();
                };
                ensureReady();
                const editing = binding.mode === DesignerMode.EDIT;
                if (editing !== Boolean(options)) throw new Error('编辑项目必须通过设计器编辑会话打开。');
                const [{createProjectSession}, {default: DesignerProjectView}] = await Promise.all([
                    import('./createProjectSession.ts'),
                    import('./internal/designer/loader/DesignerProjectView.ts'),
                    editing ? import('./internal/legacy-global/ExportEditGlobalMember.ts')
                        : import('./internal/legacy-global/ExportViewGlobalMember.ts'),
                ]);
                ensureReady();
                return () => {
                    ensureReady();
                    const model = options?.createModel();
                    try {
                        const view = new DesignerProjectView(binding.mode, runtimeContext, binding, model, options?.createNavigation());
                        const session = createProjectSession(view, options && {
                            ...options,
                            onEditorLoaded: catalogChanged,
                            onClose: workspace => {
                                editingWorkspaces.delete(workspace);
                                options.onClose(workspace);
                            },
                        });
                        if (session.editing) editingWorkspaces.set(session.editing, view);
                        return session;
                    } catch (error) {
                        model?.dispose();
                        throw error;
                    }
                };
            };
            context.provide(designerProjectHostKey, {
                prepare: binding => prepareProject(binding),
                prepareEditing: prepareProject,
            });
            context.provide(designerRuntimeKey, {
                async prepareInspectorDomain(editing, host, signal) {
                    ensureActive();
                    const view = editingWorkspaces.get(editing);
                    const navigation = view?.navigation;
                    if (paused || signal?.aborted || !view || !navigation) throw createAbortError();
                    const requestGeneration = generation;
                    const manager = navigation.currentManager;
                    const managerGeneration = manager?.getRuntimeGeneration();
                    const sceneVersion = navigation.sceneVersion;
                    const scene = editing.readScene();
                    const workspace = editing.read();
                    if (!manager || !scene || !workspace
                        || manager.runtimeContext !== runtimeContext
                        || scene.version !== sceneVersion
                        || !scene.isActive())
                        throw new Error('只有活动的编辑场景可以准备属性面板。');

                    const isActive = () => active && generation === requestGeneration
                        && !signal?.aborted && editingWorkspaces.has(editing)
                        && navigation.currentManager === manager
                        && navigation.sceneVersion === sceneVersion
                        && managerGeneration !== undefined
                        && manager.isRuntimeActive(managerGeneration)
                        && scene.version === sceneVersion && scene.isActive()
                        && sameWorkspace(editing.read(), workspace);
                    const canWrite = () => isActive() && !paused && host.canWrite();
                    const [{createInspectorDomain}, componentCatalog] = await Promise.all([
                        import('./internal/inspector/createInspectorDomain.ts'),
                        prepareCatalog(),
                    ]);
                    ensureActive();
                    if (!canWrite()) throw createAbortError();
                    return createInspectorDomain({
                        sceneVersion,
                        manager,
                        scene,
                        catalog: componentCatalog,
                        signal,
                        recordChange: host.recordChange,
                        readFontOptions: () => view.fonts.map(({label, value}) => ({label, value})),
                        isActive,
                        canWrite,
                        emit: host.emit,
                        select: host.select,
                    });
                },
                async prepareBlueprintNodes() {
                    ensureActive();
                    if (paused) throw createAbortError();
                    const requestGeneration = generation;
                    const registry = await runtimeContext.blueprintRuntime.prepareNodes();
                    if (!active || paused || generation !== requestGeneration) throw createAbortError();
                    return registry;
                },
                async prepareAiDraftRenderer(editing, scope, sceneVersion, signal, onDraftChanged) {
                    const navigation = editingWorkspaces.get(editing)?.navigation;
                    if (paused || signal.aborted || !navigation) throw createAbortError();
                    const scene = editing.readScene();
                    const manager = navigation.currentManager;
                    if (!scene || !manager || scene.version !== sceneVersion
                        || !sameWorkspace(editing.read(), scope) || !scene.isActive())
                        throw createAbortError();
                    const requestGeneration = generation;
                    const [{createDesignerAiDraftRenderer}, componentCatalog] = await Promise.all([
                        import('./aiDraftRenderer.ts'), prepareCatalog(),
                    ]);
                    ensureActive();
                    if (paused || signal.aborted) throw createAbortError();
                    const isActive = () => active && !paused && generation === requestGeneration && !signal.aborted
                        && editingWorkspaces.has(editing)
                        && navigation.currentManager === manager
                        && navigation.sceneVersion === sceneVersion
                        && scene.isActive()
                        && sameWorkspace(editing.read(), scope);
                    if (!isActive()) throw createAbortError();
                    const renderer = createDesignerAiDraftRenderer(manager, componentCatalog, scope, scene.identity, sceneVersion, isActive, onDraftChanged);
                    let disposed = false;
                    let unregisterDispose: () => void = () => undefined;
                    const dispose = () => {
                        if (disposed) return;
                        disposed = true;
                        signal.removeEventListener('abort', dispose);
                        aiRendererDisposers.delete(dispose);
                        const unregister = unregisterDispose;
                        unregisterDispose = () => undefined;
                        unregister();
                        renderer.dispose();
                    };
                    try {
                        unregisterDispose = context.onDispose(dispose);
                    } catch (error) {
                        try { dispose(); } catch (cleanupError) { throw new AggregateError([error, cleanupError], '注册 AI 草稿清理失败。'); }
                        throw error;
                    }
                    aiRendererDisposers.add(dispose);
                    signal.addEventListener('abort', dispose, {once: true});
                    if (signal.aborted) {
                        dispose();
                        throw createAbortError();
                    }
                    return {
                        ...renderer,
                        dispose,
                    };
                },
                registerHostConfigPanels: registerHostPanels,
            }, {registerHostConfigPanels: 'cleanup'});
            context.onRuntimeService(agentToolsKey, tools =>
                tools.registerAll(catalogTools(prepareCatalog, context.get(backendRequestKey))));
            context.provide(designerCatalogKey, {
                async assertComponentDocumentVersions(request) {
                    if (!Array.isArray(request.componentDocumentIdentities)) return;
                    const {assertComponentDocumentVersions} = await import('./agent/ComponentDocumentVersions.ts');
                    assertComponentDocumentVersions(request, await prepareCatalog());
                },
                prepare() {
                    return prepareCatalog();
                },
            });
            const disposeOwnedResources = () => {
                const cleanupErrors: unknown[] = [];
                [...aiRendererDisposers].reverse().forEach(dispose => {
                    try { dispose(); } catch (error) { cleanupErrors.push(error); }
                });
                [...hostPanelDisposers].reverse().forEach(dispose => {
                    try { dispose(); } catch (error) { cleanupErrors.push(error); }
                });
                editingWorkspaces.clear();
                try { runtimeContext.dispose(); } catch (error) { cleanupErrors.push(error); }
                if (cleanupErrors.length) throw new AggregateError(cleanupErrors, 'Designer runtime resource cleanup failed.');
            };
            context.onStop({
                pause() {
                    paused = true;
                    runtimeContext.pauseEffects();
                },
                cancel() {
                    if (!active) return;
                    paused = false;
                    runtimeContext.resumeEffects();
                },
            });
            context.onDispose(() => {
                active = false;
                generation += 1;
                catalog = undefined;
                disposeOwnedResources();
            });
        },
    };
}
