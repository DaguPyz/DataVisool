/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {throttle} from 'lodash';
import NProgress from 'nprogress';
import {createElement} from 'react';
import type {BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {EditorProjectSaveScope, EditorProjectSaveSession} from '@datavisool/sdk/plugin/contracts/editorProject';
import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {BaseApi} from '@/api/engineering/BaseApi.ts';
import {LocalizedText} from '@/i18n/LocalizedText.tsx';
import {serializeProjectSnapshot} from '@/shared/designer/serializeProjectSnapshot.ts';
import {createProjectSaveStatusStore} from './projectSaveStatus.ts';
import 'nprogress/nprogress.css';
import './projectSaveProgress.less';

interface SaveLifecycle {
    isAccepting(): boolean;
    trackTask<T>(task: Promise<T>): Promise<T>;
}

export function createProjectSaveSession(
    scope: EditorProjectSaveScope,
    backendRequest: BackendRequestService,
    globalMessage: GlobalMessageService,
    lifecycle: SaveLifecycle,
): EditorProjectSaveSession {
    const {project, enqueue, isReplaced} = scope;
    const api = new BaseApi(backendRequest);
    const saveStatus = createProjectSaveStatusStore();
    let closed = false;
    let pending = 0;
    let statusGeneration = 0;

    const isAccepting = () => !closed && scope.canEdit() && lifecycle.isAccepting();
    const activeWorkspaceId = () => project.editing?.read()?.activeId ?? project.getProjectId();
    const canUpdateStatus = (workspaceId: string | undefined, generation: number) =>
        !closed && generation === statusGeneration && activeWorkspaceId() === workspaceId;
    const reportError = (source: string) => globalMessage.error(createElement(LocalizedText, {source}));
    const resetStatus = () => {
        statusGeneration++;
        saveStatus.reset();
    };

    const performSave = async (switchingWorkspace: boolean) => {
        const statusWorkspaceId = activeWorkspaceId();
        const generation = statusGeneration;
        NProgress.configure({minimum: 0.5});
        NProgress.start();
        pending++;
        if (canUpdateStatus(statusWorkspaceId, generation)) {
            saveStatus.setSaving(true);
            saveStatus.setSaveState('saving');
        }
        try {
            const snapshot = project.getSnapshot();
            const data = snapshot && serializeProjectSnapshot(snapshot);
            let replacedByImport = false;
            const result = data ? await enqueue(async () => {
                if (isReplaced(data.id)) {
                    replacedByImport = true;
                    return false;
                }
                return api.updateProject(data);
            }) : false;
            if (closed) return false;
            if (replacedByImport && switchingWorkspace) {
                if (canUpdateStatus(statusWorkspaceId, generation)) saveStatus.reset();
                return true;
            }
            if (result) {
                if (canUpdateStatus(statusWorkspaceId, generation)) {
                    saveStatus.setLatestSaveTime(new Date().toLocaleTimeString());
                    saveStatus.setSaveState('saved');
                }
                return true;
            }
            if (canUpdateStatus(statusWorkspaceId, generation)) {
                saveStatus.setSaveState('failed');
                reportError(replacedByImport ? '项目已导入，请重新加载后再保存' : '保存失败');
            }
            return false;
        } catch (error) {
            if (canUpdateStatus(statusWorkspaceId, generation)) {
                saveStatus.setSaveState('failed');
                console.error('保存项目失败', error);
                reportError('保存失败');
            }
            return false;
        } finally {
            pending--;
            if (!closed && pending === 0) {
                if (canUpdateStatus(statusWorkspaceId, generation)) saveStatus.setSaving(false);
                NProgress.done();
            }
        }
    };
    const save = (switchingWorkspace = false) =>
        isAccepting() ? lifecycle.trackTask(performSave(switchingWorkspace)) : Promise.resolve(false);
    const throttledSave = throttle(save, 5000, {trailing: false});

    return {
        status: Object.freeze({read: saveStatus.read, subscribe: saveStatus.subscribe}),
        save,
        saveThrottled() { void throttledSave(); },
        resetStatus,
        close() {
            if (closed) return;
            closed = true;
            throttledSave.cancel();
            if (pending) NProgress.done();
            resetStatus();
        },
    };
}
