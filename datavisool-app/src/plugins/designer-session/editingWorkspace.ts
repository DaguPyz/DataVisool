/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {DesignerComponentDataAccess, DesignerWorkspaceIdentity} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import type {ProjectLoadBinding} from '@datavisool/sdk/plugin/contracts/projectLoading';
import type {
    DesignerManagedEditingWorkspace, DesignerWorkspaceCanvas, DesignerWorkspaceEvents, DesignerWorkspaceRuntime,
} from '@datavisool/sdk/plugin/contracts/designerSession';
import {DesignerScene, type IDesignerManager} from '@datavisool/sdk/types';
import {runInAction} from 'mobx';

export function createEditingWorkspace<Canvas extends DesignerWorkspaceCanvas>(
    host: DesignerWorkspaceRuntime<Canvas>,
    binding: ProjectLoadBinding | undefined,
    readSubproject: (rootId: string, id: string, signal: AbortSignal) => Promise<{name?: string} | undefined>,
    events: DesignerWorkspaceEvents,
    sessionCanWrite: () => boolean,
): DesignerManagedEditingWorkspace {
    const {navigation: managerStore} = host;
    const ownsEditor = () => host.ownsEditor();
    const canWrite = () => sessionCanWrite() && host.canWrite();
    let pending: AbortController | undefined;
    let mountedScene: ReturnType<typeof host.createEditingScene> | undefined;

    const disposeCurrentScene = () => {
        mountedScene?.dispose();
        mountedScene = undefined;
    };

    const read = () => {
        if (!ownsEditor() || !host.loaded) return;
        const rootId = host.readRoot().id;
        const activeId = managerStore.currentFinalManager?.id;
        const nested = managerStore.currentManager !== managerStore.currentFinalManager;
        const stack = managerStore.managerStack;
        const finalIndex = stack.lastIndexOf(managerStore.currentFinalManager!);
        const currentIndex = stack.lastIndexOf(managerStore.currentManager!);
        const loopPath: string[] = [];
        if (nested) {
            if (finalIndex < 0 || currentIndex <= finalIndex) return;
            for (let index = finalIndex + 1; index <= currentIndex; index++) {
                const parent = stack[index - 1];
                const child = stack[index];
                const layerId = host.readNestedLayerId(parent, child);
                if (!layerId) return;
                loopPath.push(layerId);
            }
        }
        if (rootId && activeId) return {rootId, activeId, nested, loopPath: Object.freeze(loopPath)};
    };

    const dispose = (canvas: Canvas) => {
        try { host.disposeCanvas(canvas); }
        catch (error) { console.error('释放旧工作空间失败', error); }
    };
    const bindScene = (canvas: Canvas, version: number) => {
        disposeCurrentScene();
        mountedScene = host.createEditingScene(canvas, version, () => ownsEditor() && host.loaded
            && managerStore.currentManager === canvas && managerStore.sceneVersion === version, canWrite, events);
    };

    const notifyChange = () => {
        const workspace = read();
        if (workspace) events.workspaceChanged(workspace);
    };

    const activate = (manager: Canvas, workspace: DesignerWorkspaceIdentity) => {
        if (!canWrite()) return;
        const root = host.readRoot();
        const previous = managerStore.currentFinalManager;
        const previousStack = managerStore.managerStack;
        const isRoot = manager.id === workspace.rootId;
        runInAction(() => {
            if (isRoot) host.setRoot(manager);
            host.showCanvas(manager);
            managerStore.resetManagerStack(manager, isRoot, isRoot ? DesignerScene.DEFAULT : DesignerScene.SUB_PROJECT);
        });
        bindScene(manager, managerStore.sceneVersion);
        notifyChange();
        if (previous && previous !== root && previous !== manager) dispose(previous);
        if (isRoot && root !== manager) dispose(root);
        if (previous && previous !== manager && (previous !== root || isRoot)) {
            for (const nested of previousStack) {
                if (nested.scene === DesignerScene.LOOP_CONTAINER) dispose(nested);
            }
        }
    };

    const install = (id: string, name: string | undefined, data: IDesignerManager, workspace: DesignerWorkspaceIdentity, dataAccess?: DesignerComponentDataAccess) => {
        const scene = id === workspace.rootId ? DesignerScene.DEFAULT : DesignerScene.SUB_PROJECT;
        const manager = host.createCanvas(scene, {...data, id, name}, dataAccess);
        activate(manager, workspace);
        return true;
    };

    const cancelLoad = () => {
        pending?.abort();
        pending = undefined;
    };

    const load = async (getWorkspace: (workspace: DesignerWorkspaceIdentity, signal: AbortSignal) => Promise<boolean>) => {
        if (!canWrite()) return false;
        cancelLoad();
        const workspace = read();
        if (!workspace) return false;
        const request = new AbortController();
        pending = request;
        try {
            const result = await host.trackOperation(getWorkspace(workspace, request.signal));
            return canWrite() && result;
        } catch (error) {
            if (request.signal.aborted) return false;
            throw error;
        } finally {
            if (pending === request) pending = undefined;
        }
    };

    const readPersistableCanvas = (scope: 'active' | 'root' = 'active') => {
        if (!ownsEditor() || !host.loaded) return;
        return scope === 'root' ? host.readRoot() : managerStore.currentFinalManager;
    };

    return {
        read,
        activateLoadedRoot() {
            if (ownsEditor()) managerStore.resetManagerStack(host.readRoot());
        },
        getProjectId() { return readPersistableCanvas()?.id ?? undefined; },
        getSnapshot(scope) {
            const canvas = readPersistableCanvas(scope);
            if (canvas?.id) return {id: canvas.id, name: canvas.name ?? undefined, data: host.readSnapshot(canvas)};
        },
        readScene() {
            if (!read()) return;
            const manager = managerStore.currentManager;
            if (!manager) return;
            const version = managerStore.sceneVersion;
            if (mountedScene?.scene.version !== version) bindScene(manager, version);
            return mountedScene?.scene;
        },
        enterLoopContainer(layerId) {
            if (!canWrite() || !read()) return false;
            const parent = managerStore.currentManager;
            const nestedCanvas = parent && host.readNestedCanvas(parent, layerId);
            if (!nestedCanvas || managerStore.managerStack.includes(nestedCanvas.canvas)) return false;
            const nested = nestedCanvas.canvas;
            cancelLoad();
            nestedCanvas.seedSampleData();
            runInAction(() => {
                host.showCanvas(nested);
                managerStore.pushManager(nested);
                managerStore.setCurrentManager(nested, false, DesignerScene.LOOP_CONTAINER);
            });
            disposeCurrentScene();
            notifyChange();
            return true;
        },
        leaveLoopContainer() {
            if (!canWrite() || !read() || managerStore.managerStack.length <= 1) return false;
            const parent = managerStore.managerStack.at(-2);
            if (!parent) return false;
            cancelLoad();
            runInAction(() => {
                host.showCanvas(parent);
                managerStore.popManager();
                managerStore.setCurrentManager(parent);
            });
            disposeCurrentScene();
            notifyChange();
            return true;
        },
        cancelLoad,
        dispose() {
            cancelLoad();
            disposeCurrentScene();
        },
        open(id, {refresh = false} = {}) {
            return load(async (workspace, signal) => {
                if (!refresh) {
                    if (id === workspace.activeId && !workspace.nested) return true;
                    if (id === workspace.rootId) {
                        activate(host.readRoot(), workspace);
                        return true;
                    }
                }
                const input = await binding?.open(id, {signal, referenced: false});
                if (signal.aborted || !input) return false;
                const target = await input.readProject();
                if (signal.aborted || !read() || target?.id !== id || !target.data) return false;
                return install(id, target.name, target.data, workspace, input.dataAccess);
            });
        },
        restore(id, data) {
            return load(async (workspace, signal) => {
                if (id === workspace.rootId)
                    return install(id, host.readRoot().name ?? undefined, data, workspace);
                const target = await readSubproject(workspace.rootId, id, signal);
                if (signal.aborted || !read() || !target) return false;
                return install(id, target.name, data, workspace);
            });
        },
        rename(id, name) {
            if (!canWrite() || read()?.activeId !== id) return;
            host.renameCanvas(managerStore.currentFinalManager!, name);
        },
    };
}
