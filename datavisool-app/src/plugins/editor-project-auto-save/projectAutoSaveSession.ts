/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {EditorProjectAutoSaveScope} from '@datavisool/sdk/plugin/contracts/editorProject';

interface AutoSaveLifecycle {
    canEdit(): boolean;
    openRecovery(): void;
    closeRecovery(): void;
    enqueueWrite(write: () => Promise<void>): Promise<void>;
}

export function startProjectAutoSave(scope: EditorProjectAutoSaveScope, lifecycle: AutoSaveLifecycle) {
    const {rootProjectId, project} = scope;
    const snapshotKey = `DATAVISOOL_${rootProjectId}`;
    const errorKey = `PROJECT_ERROR_${rootProjectId}`;
    let closed = false;
    let restore: AbortController | undefined;
    const canEdit = () => !closed && scope.canEdit() && lifecycle.canEdit();
    const cancelRestore = () => { restore?.abort(); };

    const writeSnapshot = async (emergencyName?: string) => {
        try {
            const snapshot = project.getSnapshot();
            if (!snapshot) return;
            const name = emergencyName ?? project.name;
            await lifecycle.enqueueWrite(async () => {
                if (!canEdit()) return;
                const {saveLocalProjectSnapshot} = await import('./localProjectSnapshot.ts');
                if (!canEdit()) return;
                await saveLocalProjectSnapshot(snapshotKey, snapshot, {id: rootProjectId, name});
                if (emergencyName && canEdit()) localStorage.setItem(errorKey, '1');
            });
        } catch (error) {
            if (canEdit()) console.error('写入项目快照失败', error);
        }
    };
    const snapshot = (emergencyName?: string) => {
        if (canEdit()) void writeSnapshot(emergencyName);
    };
    const backupOnNetworkError = () => snapshot('紧急错误备份');
    const snapshotTimer = window.setInterval(() => snapshot(), 5 * 60 * 1000);
    const recoveryTimer = window.setTimeout(() => {
        if (canEdit() && project.loaded && localStorage.getItem(errorKey) === '1') lifecycle.openRecovery();
    }, 2000);

    const originalFetch = window.fetch;
    const wrappedFetch: typeof window.fetch = async (input, init) => {
        try {
            return await originalFetch.call(window, input, init);
        } catch (error) {
            if (!(error instanceof DOMException && error.name === 'AbortError')) backupOnNetworkError();
            throw error;
        }
    };
    window.fetch = wrappedFetch;

    return {
        snapshotKey,
        errorKey,
        canEdit,
        cancelRestore,
        backupOnNetworkError,
        async restoreSnapshot(content: string) {
            if (!canEdit() || restore) return false;
            const request = new AbortController();
            restore = request;
            try {
                const {readLocalProjectSnapshot} = await import('./localProjectSnapshot.ts');
                if (!canEdit() || request.signal.aborted) return false;
                const snapshot = readLocalProjectSnapshot(content);
                return snapshot ? await scope.restoreWorkspace(snapshot.id, snapshot.data, request.signal) : false;
            } finally {
                restore = undefined;
            }
        },
        close() {
            if (closed) return;
            closed = true;
            clearInterval(snapshotTimer);
            clearTimeout(recoveryTimer);
            cancelRestore();
            if (window.fetch === wrappedFetch) window.fetch = originalFetch;
            lifecycle.closeRecovery();
        },
    };
}
