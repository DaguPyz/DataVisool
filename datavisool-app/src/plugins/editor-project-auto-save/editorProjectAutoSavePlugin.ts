/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy} from 'react';
import {IconMemoryCard} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {DesignerProjectSession} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {editorProjectKey} from '@datavisool/sdk/plugin/contracts/editorProject';
import {editorProjectActionsKey} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {startProjectAutoSave} from './projectAutoSaveSession.ts';

const overlayId = 'project.restore';

export function createEditorProjectAutoSavePlugin(): Plugin {
    return {
        id: 'editor-project-auto-save',
        version: '0.1.0',
        requires: [editorProjectKey, editorLayoutKey, editorProjectActionsKey, globalMessageKey],
        provides: [],
        activate(context) {
            const editorProject = context.get(editorProjectKey);
            const editorLayout = context.get(editorLayoutKey);
            const editorProjectActions = context.get(editorProjectActionsKey);
            const sessions = new Map<DesignerProjectSession, ReturnType<typeof startProjectAutoSave>>();
            let pendingWrites = Promise.resolve();
            let accepting = true;
            const lifecycle = {
                canEdit: () => accepting,
                openRecovery: () => { editorLayout.openOverlay(overlayId); },
                closeRecovery: () => editorLayout.closeOverlay(overlayId),
                enqueueWrite(write: () => Promise<void>) {
                    const result = pendingWrites.then(write);
                    pendingWrites = result.catch(() => {});
                    return result;
                },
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

            const RestoreOverlay = lazy(() => import('./RestoreLocalStorage.tsx'));
            context.onDispose(editorLayout.registerOverlay({
                id: overlayId,
                group: 'workspace',
                View: ({onClose, project}) => {
                    const session = sessions.get(project);
                    return session ? createElement(RestoreOverlay, {session, onClose}) : null;
                },
            }));
            context.onDispose(editorProjectActions.registerProjectMenuItem({
                id: 'local-auto-save',
                label: '本地自动存储恢复',
                order: 20,
                icon: createElement(IconMemoryCard, {size: 17}),
                onSelect() { if (accepting) editorLayout.openOverlay(overlayId); },
            }));
            context.onDispose(editorProject.registerAutoSave(scope => {
                const session = startProjectAutoSave(scope, lifecycle);
                sessions.set(scope.project, session);
                return () => {
                    if (sessions.delete(scope.project)) session.close();
                };
            }));
        },
    };
}
