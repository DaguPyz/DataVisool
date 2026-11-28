/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement} from 'react';
import type {IDesignerManager} from '@datavisool/sdk/types';
import type {DesignerProjectSession} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import type {
    EditorProjectActions, EditorProjectAutoSaveScope, EditorProjectExportRequest, EditorProjectImportRequest,
    EditorProjectPublishRequest, EditorProjectSaveFactory, EditorProjectSaveStatus, EditorProjectWriteQueue,
} from '@datavisool/sdk/plugin/contracts/editorProject';
import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {LocalizedText} from '@/i18n/LocalizedText.tsx';
import {isTauriRuntime, openDesktopWebview} from '@/util/TauriCompatUtil.ts';
import {withDesktopWebviewUserAgent} from '@/util/WebviewUserAgentUtil.ts';

const liveText = (source: string) => createElement(LocalizedText, {source});
const idleSaveState = Object.freeze({saving: false, saveState: 'idle', latestSaveTime: ''} as const);
const unavailableSaveStatus: EditorProjectSaveStatus = {
    read: () => idleSaveState,
    subscribe: () => () => {},
};

type ReadTransfer<Request, Result = void> =
    () => ((input: Request, controller: AbortController) => Promise<Result | undefined>) | undefined;
interface ProjectOperations {
    readonly createSave?: EditorProjectSaveFactory;
    hasSave(): boolean;
    startAutoSave(scope: EditorProjectAutoSaveScope): (() => void) | undefined;
    readonly readImport: ReadTransfer<EditorProjectImportRequest>;
    readonly readExport: ReadTransfer<EditorProjectExportRequest>;
    readonly readPublish: ReadTransfer<EditorProjectPublishRequest, string>;
}

interface ProjectOverlayControl {
    isActive(): boolean;
    close(id: string): void;
    registerPauseCleanup(cleanup: () => void): () => void;
}

type TrackProjectTask = <T>(task: Promise<T>) => Promise<T>;

export function createProjectActions(
    id: string,
    project: DesignerProjectSession,
    enqueue: EditorProjectWriteQueue,
    operations: ProjectOperations,
    overlays: ProjectOverlayControl,
    globalMessage: GlobalMessageService,
    trackProjectTask: TrackProjectTask,
): EditorProjectActions {
    let closed = false;
    let workspaceChange: {id: string; kind: 'switch' | 'restore'} | undefined;
    let transfer: AbortController | undefined;
    let releaseRequest: AbortController | undefined;
    let stopAutoSave: (() => void) | undefined;
    const importedWorkspaces = new Set<string>();
    const isReplaced = (workspaceId: string) => importedWorkspaces.has(workspaceId);
    const canEdit = () => !closed && overlays.isActive();
    const editing = project.editing;
    const workspaceNotice = 'switchWorkspace';

    const cancelWorkspaceChange = () => {
        if (workspaceChange) globalMessage.destroy(workspaceNotice);
        workspaceChange = undefined;
        editing?.cancelLoad();
    };
    const unregisterPauseCleanup = overlays.registerPauseCleanup(cancelWorkspaceChange);

    const beginWorkspaceChange = (target: string, kind: 'switch' | 'restore') => {
        cancelWorkspaceChange();
        transfer?.abort();
        return workspaceChange = {id: target, kind};
    };

    const startTransfer = (operation: (controller: AbortController) => Promise<void>, failureMessage: string) => {
        if (closed || !overlays.isActive()) return;
        transfer?.abort();
        const request = new AbortController();
        transfer = request;
        const task = trackProjectTask(Promise.resolve().then(() => operation(request)));
        void task.catch(error => {
            if (!request.signal.aborted) {
                console.error(failureMessage, error);
                globalMessage.error(liveText(error instanceof Error ? error.message : failureMessage));
            }
        }).finally(() => {
            if (transfer === request) transfer = undefined;
        });
    };

    const openWorkspace = async (target: string) => {
        const opened = await editing?.open(target, {refresh: importedWorkspaces.has(target)});
        if (opened) importedWorkspaces.delete(target);
        return opened;
    };

    const restoreWorkspace = (targetId: string | undefined, data: IDesignerManager, signal: AbortSignal) => trackProjectTask((async () => {
        const current = editing?.read();
        if (!canEdit() || !editing || !current || signal.aborted) return false;
        const target = targetId ?? current.rootId;
        const change = beginWorkspaceChange(target, 'restore');
        const cancelRestore = () => {
            if (workspaceChange === change) cancelWorkspaceChange();
        };
        signal.addEventListener('abort', cancelRestore, {once: true});
        try {
            const restored = await editing.restore(target, data);
            if (!restored || !canEdit() || workspaceChange !== change) return false;
            importedWorkspaces.delete(target);
            saveSession?.resetStatus();
            return true;
        } finally {
            signal.removeEventListener('abort', cancelRestore);
            cancelRestore();
        }
    })());

    const saveSession = operations.createSave?.({project, enqueue, canEdit, isReplaced});
    const hasSave = () => saveSession !== undefined && operations.hasSave();
    const save = () => saveSession?.save() ?? Promise.resolve(false);

    return {
        rootProjectId: id,
        canEdit,
        hasOperation(operation) {
            if (operation === 'save') return hasSave();
            return (operation === 'import' ? operations.readImport() : operations.readExport()) !== undefined;
        },
        readWorkspace: () => editing?.read(),
        switchWorkspace(target) {
            return trackProjectTask((async () => {
                const current = editing?.read();
                if (!canEdit() || !editing || !current || !hasSave()) return;
                if (target === current.activeId && !current.nested && !importedWorkspaces.has(target)) {
                    cancelWorkspaceChange();
                    return;
                }
                if (workspaceChange?.id === target && workspaceChange.kind === 'switch') return;
                const change = beginWorkspaceChange(target, 'switch');
                globalMessage.open({key: workspaceNotice, type: 'loading', content: liveText('正在切换工作空间'), duration: 0});
                try {
                    if (!(await saveSession?.save(true)) || workspaceChange !== change || closed || !overlays.isActive()) return;
                    const activated = await openWorkspace(target);
                    if (workspaceChange !== change || closed || !overlays.isActive()) return;
                    if (activated) {
                        saveSession?.resetStatus();
                        globalMessage.success(liveText('切换成功'));
                    }
                    else globalMessage.error(liveText('切换工作空间失败'));
                } catch (error) {
                    if (workspaceChange === change) {
                        console.error('切换工作空间失败', error);
                        globalMessage.error(liveText('切换工作空间失败'));
                    }
                } finally {
                    if (workspaceChange === change) cancelWorkspaceChange();
                }
            })());
        },
        onWorkspaceDeleted(deletedId) {
            return trackProjectTask((async () => {
                const current = editing?.read();
                if (closed || !overlays.isActive() || !editing || !current) return;
                if (current.activeId === deletedId) {
                    transfer?.abort();
                    const change = beginWorkspaceChange(current.rootId, 'switch');
                    try {
                        if (await openWorkspace(current.rootId) && workspaceChange === change && !closed && overlays.isActive()) {
                            saveSession?.resetStatus();
                        }
                    } finally {
                        if (workspaceChange === change) cancelWorkspaceChange();
                    }
                } else if (workspaceChange?.id === deletedId) {
                    cancelWorkspaceChange();
                }
                importedWorkspaces.delete(deletedId);
            })());
        },
        renameWorkspace(target, name) {
            if (!closed && overlays.isActive()) editing?.rename(target, name);
        },
        saveStatus: saveSession?.status ?? unavailableSaveStatus,
        save,
        openPreview() {
            return trackProjectTask((async () => {
                if (!canEdit() || !hasSave()) return;
                const projectId = project.getProjectId();
                if (!projectId) return;
                const isTauri = isTauriRuntime();
                // Reserve the browser window while the click still has user activation.
                const previewWindow = isTauri ? null : window.open('about:blank', '_blank');
                if (!(await save()) || closed || !overlays.isActive()) {
                    previewWindow?.close();
                    return;
                }
                const url = `/preview?${new URLSearchParams({id: projectId})}`;
                if (isTauri) {
                    void openDesktopWebview(`preview-${projectId}`, withDesktopWebviewUserAgent({
                        url,
                        title: 'DataVisool Preview',
                        decorations: false,
                        width: 1280,
                        height: 800,
                    }));
                } else if (previewWindow && !previewWindow.closed) {
                    previewWindow.location.replace(url);
                }
            })());
        },
        publish(options, signal) {
            return trackProjectTask((async () => {
                const run = operations.readPublish();
                if (!run || !canEdit() || signal.aborted || releaseRequest) return;
                const root = project.getSnapshot('root');
                if (!root) return;
                if (importedWorkspaces.has(root.id)) throw new Error('项目已导入，请重新加载后再发布');
                const request = new AbortController();
                const abort = () => request.abort();
                signal.addEventListener('abort', abort, {once: true});
                releaseRequest = request;
                try {
                    const enqueuePublish: EditorProjectWriteQueue = write => enqueue(async () => {
                        if (!request.signal.aborted && importedWorkspaces.has(root.id))
                            throw new Error('项目已导入，请重新加载后再发布');
                        if (request.signal.aborted || closed || !overlays.isActive()) return undefined;
                        return write();
                    });
                    return await run({
                        snapshot: root, options, enqueue: enqueuePublish, remoteComponentPaths: project.readRemoteComponentPaths(),
                    }, request);
                } catch (error) {
                    if (!request.signal.aborted) throw error;
                } finally {
                    signal.removeEventListener('abort', abort);
                    if (releaseRequest === request) releaseRequest = undefined;
                }
            })());
        },
        importProject() {
            const run = operations.readImport();
            if (!canEdit() || !run) return;
            const projectId = project.getProjectId();
            if (!projectId) return;
            startTransfer(controller => run({
                projectId, enqueue, markImported: () => { importedWorkspaces.add(projectId); },
            }, controller), '项目导入失败');
        },
        exportProject() {
            const run = operations.readExport();
            if (!canEdit() || !run) return;
            startTransfer(async controller => {
                const snapshot = project.getSnapshot();
                if (!snapshot) return;
                if (isReplaced(snapshot.id)) throw new Error('项目已导入，请重新加载后再导出');
                await run({snapshot, remoteComponentPaths: project.readRemoteComponentPaths()}, controller);
            }, '项目导出失败');
        },
        saveThrottled() { saveSession?.saveThrottled(); },
        start() {
            if (canEdit() && !stopAutoSave) {
                stopAutoSave = operations.startAutoSave({rootProjectId: id, project, canEdit, restoreWorkspace});
            }
        },
        close() {
            if (closed) return;
            closed = true;
            cancelWorkspaceChange();
            transfer?.abort();
            releaseRequest?.abort();
            stopAutoSave?.();
            saveSession?.close();
            unregisterPauseCleanup();
            overlays.close('project.project');
        },
    };
}
