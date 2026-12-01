/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {DesignerProjectRenderActions} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import type {DesignerProjectEditOptions, ManagedProjectSession} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {DesignerMode} from '@datavisool/sdk/types';
import {Fragment, createElement} from 'react';
import canvasRender from '@/plugins/designer-runtime/internal/designer/left/layer-list/CanvasRender.ts';
import DesignerProjectView from '@/plugins/designer-runtime/internal/designer/loader/DesignerProjectView.ts';
import type DesignerManager from '@/plugins/designer-runtime/internal/designer/manager/DesignerManager.ts';
import {createWorkspaceRuntime} from './internal/createWorkspaceRuntime.ts';

export function createProjectSession(
    loader: DesignerProjectView,
    options: Partial<Pick<DesignerProjectEditOptions, 'createWorkspace' | 'onClose'>> & {onEditorLoaded?(): void} = {},
): ManagedProjectSession {
    const {registry} = loader.runtimeContext;
    const managerStore = loader.navigation;
    let closed = false;
    let writesPaused = false;
    let hasEnvironmentSnapshot = false;
    let previousEnvironmentDescriptor: PropertyDescriptor | undefined;
    let pendingEditorEnvironment: Window['DATAVISOOL_ENV'] | undefined;
    const inFlight = new Set<Promise<unknown>>();
    const trackOperation = <T,>(operation: Promise<T>): Promise<T> => {
        const tracked = operation.finally(() => inFlight.delete(tracked));
        inFlight.add(tracked);
        return tracked;
    };
    const canWrite = () => !closed && !writesPaused;
    const ownsEditor = () => window.DATAVISOOL_ENV?.editorLoader === loader;
    const editing = options.createWorkspace && managerStore && options.createWorkspace(createWorkspaceRuntime(
        loader, managerStore, () => !closed && ownsEditor(), () => canWrite() && ownsEditor(), trackOperation,
    ));
    if (editing) loader.onProjectActivated = editing.activateLoadedRoot;
    const renderKeys = new WeakMap<DesignerManager, number>();
    let nextRenderKey = 0;
    const isProjectAvailable = () => !closed && loader.loaded && (!editing || ownsEditor());
    return {
        get loaded() { return loader.loaded; },
        get name() { return loader.projectInfo.name; },
        editing,
        loadTarget: loader,
        beforeProjectLoad() {
            if (closed) throw new Error('Designer project session is closed.');
            if (!canWrite()) throw Object.assign(new Error('Designer project session is paused.'), {name: 'AbortError'});
            editing?.cancelLoad();
            if (!hasEnvironmentSnapshot) {
                hasEnvironmentSnapshot = true;
                previousEnvironmentDescriptor = Object.getOwnPropertyDescriptor(window, 'DATAVISOOL_ENV');
            }
            if (loader.mode === DesignerMode.EDIT) {
                pendingEditorEnvironment = window.DATAVISOOL_ENV = {...window.DATAVISOOL_ENV, editorLoader: loader};
            }
        },
        afterProjectLoad() {
            if (editing?.read()) options.onEditorLoaded?.();
        },
        getProjectId() {
            if (!isProjectAvailable()) return;
            return editing ? editing.getProjectId() : loader.designerManager.id ?? undefined;
        },
        getSnapshot(scope) {
            if (!isProjectAvailable()) return;
            if (editing) return editing.getSnapshot(scope);
            const manager = loader.designerManager;
            if (manager.id) return {id: manager.id, name: manager.name ?? undefined, data: manager.getData()};
        },
        readRemoteComponentPaths() {
            if (!isProjectAvailable()) return {};
            const paths: Record<string, string> = {};
            for (const [type, remote] of Object.entries(registry.remoteComponents)) {
                if (registry.definitions[type]?.getBaseInfo().source === 'remote') paths[type] = remote.script;
            }
            return paths;
        },
        renderCanvas(actions?: DesignerProjectRenderActions) {
            const manager = editing && ownsEditor()
                ? managerStore?.currentManager ?? loader.designerManager
                : loader.designerManager;
            const {width, height, adaptationType} = manager.canvasManager.canvasConfig;
            let renderKey = renderKeys.get(manager);
            if (renderKey === undefined) {
                renderKey = nextRenderKey++;
                renderKeys.set(manager, renderKey);
            }
            const sceneVersion = editing?.readScene()?.version;
            const runtimeActions = actions && sceneVersion !== undefined ? {
                auxiliaryBorder: actions.auxiliaryBorder,
                enableEvent: actions.enableEvent,
                renameLayer: (id: string, name: string) => actions.renameLayer(id, name, sceneVersion),
                updateBaseTextContent: (id: string, value: unknown) => actions.updateBaseTextContent(id, value, sceneVersion),
            } : undefined;
            return {
                width, height, adaptationType,
                filterStyle: manager.globalFilterManger.getFilterStyle(),
                content: createElement(Fragment, {key: renderKey}, canvasRender.buildCanvasComponents(manager, undefined, undefined, runtimeActions)),
            };
        },
        close() {
            if (closed) return;
            closed = true;
            loader.onProjectActivated = undefined;
            const errors: unknown[] = [];
            if (editing) options.onClose?.(editing);
            try { editing?.dispose(); } catch (error) { errors.push(error); }
            const environment = window.DATAVISOOL_ENV;
            const managers = new Set([loader.designerManager]);
            if (managerStore) {
                try {
                    managerStore.managerStack.forEach(manager => managers.add(manager));
                    if (managerStore.currentManager) managers.add(managerStore.currentManager);
                    if (managerStore.currentFinalManager) managers.add(managerStore.currentFinalManager);
                    managerStore.clear();
                } catch (error) {
                    errors.push(error);
                }
            }

            for (const manager of managers) {
                try {
                    manager.destroy();
                } catch (error) {
                    errors.push(error);
                }
            }
            try { loader.model?.dispose(); } catch (error) { errors.push(error); }
            if (hasEnvironmentSnapshot) {
                try {
                    const ownsEnvironment = !!environment && (environment === pendingEditorEnvironment
                        || managers.has(environment.currentManager as DesignerManager));
                    loader.runtimeContext.releaseProjectEnvironment([loader, ...managers], previousEnvironmentDescriptor, ownsEnvironment);
                } catch (error) {
                    errors.push(error);
                }
            }
            if (errors.length) throw new AggregateError(errors, 'Failed to close the designer project.');
        },
        pauseForStop() {
            writesPaused = true;
            editing?.cancelLoad();
        },
        async prepareForStop() {
            while (inFlight.size) await Promise.allSettled([...inFlight]);
        },
        cancelStop() {
            if (closed) return;
            writesPaused = false;
        },
    };
}
