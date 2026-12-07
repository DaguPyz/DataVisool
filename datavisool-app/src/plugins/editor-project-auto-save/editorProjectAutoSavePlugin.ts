/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy} from 'react';
import {IconMemoryCard} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {backendTransportFailedKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {DesignerProjectSession} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {editorProjectKey} from '@datavisool/sdk/plugin/contracts/editorProject';
import {editorProjectActionsKey} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import {editorShellKey} from '@datavisool/sdk/plugin/contracts/editorShell';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {createProjectDialog} from '@/shared/designer/createProjectDialog.tsx';
import {startProjectAutoSave} from './projectAutoSaveSession.ts';

const dialogId = 'project.restore';

export function createEditorProjectAutoSavePlugin(): Plugin {
    return {
        id: 'editor-project-auto-save',
        name: '自动保存',
        description: '定期在本地保存项目修改，并提供恢复入口。',
        logo: {type: 'icon', name: 'IconMemoryCard'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorProjectKey, editorShellKey, editorProjectActionsKey, globalMessageKey],
        provides: [],
        activate(context) {
            const editorProject = context.get(editorProjectKey);
            const editorProjectActions = context.get(editorProjectActionsKey);
            const sessions = new Map<DesignerProjectSession, ReturnType<typeof startProjectAutoSave>>();
            let pendingWrites = Promise.resolve();
            let accepting = true;
            const enqueueWrite = (write: () => Promise<void>) => {
                const result = pendingWrites.then(write);
                pendingWrites = result.catch(() => {});
                return result;
            };

            context.onStop({
                pause() {
                    accepting = false;
                    for (const session of sessions.values()) session.cancelRestore();
                },
                async prepare() { await pendingWrites; },
                cancel() { accepting = true; },
            });
            context.onDispose(() => {
                accepting = false;
                for (const session of sessions.values()) session.close();
                sessions.clear();
            });
            context.onDispose(context.on(backendTransportFailedKey, ({method, path}) => {
                if (!accepting || method !== 'POST' || path !== '/api/project/update') return;
                for (const session of sessions.values()) session.backupOnNetworkError();
            }));

            const RestoreDialog = lazy(() => import('./RestoreLocalStorage.tsx'));
            const recoveryDialog = createProjectDialog(({onClose, project}) => {
                const session = sessions.get(project);
                return session ? createElement(RestoreDialog, {session, onClose}) : null;
            }, project => accepting && sessions.has(project));
            context.onDispose(context.get(editorShellKey).registerProjectView({id: dialogId, View: recoveryDialog.View}));
            context.onDispose(editorProjectActions.registerProjectMenuItem({
                id: 'local-auto-save',
                label: '本地自动存储恢复',
                order: 20,
                icon: createElement(IconMemoryCard, {size: 17}),
                onSelect() { recoveryDialog.open(); },
            }));
            context.onDispose(editorProject.registerAutoSave(scope => {
                const session = startProjectAutoSave(scope, {
                    canEdit: () => accepting,
                    openRecovery() { recoveryDialog.open(scope.project); },
                    closeRecovery() { recoveryDialog.close(scope.project); },
                    enqueueWrite,
                });
                sessions.set(scope.project, session);
                return () => {
                    if (sessions.delete(scope.project)) session.close();
                };
            }));
        },
    };
}
