/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/blueprintRuntime';
import type {} from '@datavisool/sdk/plugin/contracts/dataSources';
import {
    designerLayerModelChangedKey, designerWorkspaceChangedKey, type DesignerInspectorDomainHost,
    type DesignerEditingWorkspace, type DesignerLayerModelChangedEvent, type DesignerWorkspaceIdentity,
} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {designerBlueprintChangedKey, type DesignerBlueprintChangeEvent} from '@datavisool/sdk/plugin/contracts/designerBlueprint';
import {designerCatalogChangedKey, type DesignerCatalog} from '@datavisool/sdk/plugin/contracts/designerCatalog';
import type {} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {HostConfigPanels} from '@datavisool/sdk/host';
import {registerHostConfigPanels as registerSdkHostConfigPanels} from '@datavisool/sdk/host';
import {DesignerMode} from '@datavisool/sdk/types';
import type {} from '@datavisool/sdk/plugin/contracts/projectLoading';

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
        version: '0.1.0',
        requires: ['backendRequest', 'globalMessage', 'blueprintRuntime', 'dataSources'],
        deferredOptionalRequires: ['projectLoading'],
        provides: ['designerRuntime', 'designerCatalog', 'designerProjectHost', 'designerLayerRenderers'],
        async activate(context) {
            const {default: DesignerRuntimeContext} = await import('./internal/DesignerRuntimeContext.ts');
            const editingWorkspaces = new Set<DesignerEditingWorkspace>();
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
                context.blueprintRuntime, context.globalMessage, context.backendRequest, catalogChanged, context.dataSources,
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
            const workspaceChanged = (workspace: DesignerWorkspaceIdentity) => {
                void context.emit(designerWorkspaceChangedKey, workspace).catch(error => console.error('通知工作空间变化失败', error));
            };
            const blueprintChanged = (event: DesignerBlueprintChangeEvent) => {
                if (!active) return;
                void context.emit(designerBlueprintChangedKey, event).catch(error => console.error('通知蓝图场景变化失败', error));
            };
            const layerChanged = (event: DesignerLayerModelChangedEvent) => {
                if (!active) return;
                void context.emit(designerLayerModelChangedKey, event).catch(error => console.error('通知图层模型变化失败', error));
            };
            context.provide('designerLayerRenderers', {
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
                        const {managerStack} = runtimeContext.managerStore;
                        for (const workspace of editingWorkspaces) {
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
            });
            context.provide('designerProjectHost', {
                async prepare(binding) {
                    const ensureReady = () => {
                        if (!active || paused) throw createAbortError();
                    };
                    ensureReady();
                    const editing = binding.mode === DesignerMode.EDIT;
                    const [{createProjectSession}, {default: DesignerProjectView}] = await Promise.all([
                        import('./createProjectSession.ts'),
                        import('./internal/designer/loader/DesignerProjectView.ts'),
                        editing ? import('./internal/legacy-global/ExportEditGlobalMember.ts')
                            : import('./internal/legacy-global/ExportViewGlobalMember.ts'),
                    ]);
                    ensureReady();
                    return () => {
                        ensureReady();
                        const view = new DesignerProjectView(binding.mode, runtimeContext, binding);
                        const session = createProjectSession(view, editing ? {
                            workspaceChanged, blueprintChanged, layerChanged,
                            onEditorLoaded: catalogChanged,
                            onClose: workspace => editingWorkspaces.delete(workspace),
                        } : undefined);
                        if (session.editing) editingWorkspaces.add(session.editing);
                        return session;
                    };
                },
            });
            context.provide('designerRuntime', {
                readEditingScene() {
                    if (!active) return;
                    for (const workspace of editingWorkspaces) {
                        const scene = workspace.readScene();
                        if (scene?.isActive()) return scene;
                    }
                },
                async prepareInspectorDomain(host: DesignerInspectorDomainHost, signal?: AbortSignal) {
                    ensureActive();
                    if (paused || signal?.aborted) throw createAbortError();
                    const requestGeneration = generation;
                    const manager = runtimeContext.managerStore.currentManager;
                    const managerGeneration = manager?.getRuntimeGeneration();
                    const sceneVersion = runtimeContext.managerStore.sceneVersion;
                    const editing = [...editingWorkspaces].find(candidate => {
                        const candidateScene = candidate.readScene();
                        return Boolean(candidateScene?.isActive() && candidateScene.version === sceneVersion);
                    });
                    const scene = editing?.readScene();
                    const workspace = editing?.read();
                    if (!editing || !manager || !scene || !workspace || sceneVersion === undefined
                        || manager.runtimeContext !== runtimeContext
                        || scene.version !== sceneVersion
                        || !scene.isActive())
                        throw new Error('只有活动的编辑场景可以准备属性面板。');

                    const isActive = () => active && generation === requestGeneration
                        && !signal?.aborted && editingWorkspaces.has(editing)
                        && runtimeContext.managerStore.currentManager === manager
                        && runtimeContext.managerStore.sceneVersion === sceneVersion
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
                        isActive,
                        canWrite,
                        emit: host.emit,
                        select: host.select,
                    });
                },
                async prepare(mode) {
                    if (!active || paused) throw createAbortError();
                    const loading = context.getOptional('projectLoading');
                    if (!loading) throw new Error('项目加载框架未启用');
                    return loading.prepare(mode);
                },
                async prepareBlueprintNodes() {
                    ensureActive();
                    if (paused) throw createAbortError();
                    const requestGeneration = generation;
                    const registry = await runtimeContext.blueprintRuntime.prepareNodes();
                    if (!active || paused || generation !== requestGeneration) throw createAbortError();
                    return registry;
                },
                async prepareAiDraftRenderer(scope, sceneVersion, signal, onDraftChanged) {
                    ensureActive();
                    if (paused || signal.aborted) throw createAbortError();
                    const {managerStore} = runtimeContext;
                    ensureActive();
                    if (paused || signal.aborted) throw createAbortError();
                    const editing = [...editingWorkspaces].find(candidate => {
                        const candidateScene = candidate.readScene();
                        return candidateScene?.version === sceneVersion && candidateScene.isActive()
                            && sameWorkspace(candidate.read(), scope);
                    });
                    const scene = editing?.readScene();
                    const manager = managerStore.currentManager;
                    if (!editing || !scene || !manager || scene.version !== sceneVersion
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
                        && managerStore.currentManager === manager
                        && managerStore.sceneVersion === sceneVersion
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
            });
            context.provide('designerCatalog', {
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
