/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement} from 'react';
import {IconHardDrive} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {editorProjectKey} from '@datavisool/sdk/plugin/contracts/editorProject';
import {editorProjectActionsKey} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';

/** 持久化项目并管理保存状态。 */
export function createEditorProjectSavePlugin(): Plugin {
    return {
        id: 'editor-project-save',
        name: '项目保存',
        description: '提供手动保存操作，将编辑器中的项目修改写回后端。',
        logo: {type: 'icon', name: 'IconSave'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorProjectKey, backendRequestKey, globalMessageKey, editorProjectActionsKey],
        provides: [],
        activate(context) {
            const editorProject = context.get(editorProjectKey);
            const backendRequest = context.get(backendRequestKey);
            const globalMessage = context.get(globalMessageKey);
            const editorProjectActions = context.get(editorProjectActionsKey);
            const pending = new Set<Promise<unknown>>();
            const sessions = new Set<() => void>();
            let accepting = true;
            const isAccepting = () => accepting;
            const lifecycle = {
                isAccepting,
                trackTask<T>(task: Promise<T>): Promise<T> {
                    pending.add(task);
                    const done = () => { pending.delete(task); };
                    void task.then(done, done);
                    return task;
                },
            };

            context.onStop({
                pause() { accepting = false; },
                async prepare() { await Promise.allSettled(pending); },
                cancel() { accepting = true; },
            });
            context.onDispose(() => {
                accepting = false;
                for (const close of sessions) close();
            });
            context.onDispose(editorProject.registerSave(async () => {
                const {createProjectSaveSession} = await import('./saveProject.ts');
                return scope => {
                    if (!accepting) return;
                    const session = createProjectSaveSession(scope, backendRequest, globalMessage, lifecycle);
                    const close = () => { if (sessions.delete(close)) session.close(); };
                    sessions.add(close);
                    return {...session, close};
                };
            }));
            context.onDispose(editorProjectActions.registerProjectMenuItem({
                id: 'project-save',
                label: '保存项目',
                order: -30,
                group: 'save',
                icon: createElement(IconHardDrive, {size: 17}),
                isVisible: ({project}) => project.hasOperation('save'),
                onSelect: ({project}) => project.saveThrottled(),
            }));
        },
    };
}
