/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement} from 'react';
import {HardDiskOne} from '@icon-park/react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {} from '@datavisool/sdk/plugin/contracts/editorProject';
import type {} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import type {} from '@datavisool/sdk/plugin/contracts/globalMessage';

/** 持久化项目并管理保存状态。 */
export function createEditorProjectSavePlugin(): Plugin {
    return {
        id: 'editor-project-save',
        version: '0.1.0',
        requires: ['editorProject', 'backendRequest', 'globalMessage', 'editorProjectActions'],
        provides: [],
        activate(context) {
            const {editorProject, backendRequest, globalMessage, editorProjectActions} = context;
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
                icon: createElement(HardDiskOne, {theme: 'outline', size: 17}),
                isVisible: ({project}) => project.hasOperation('save'),
                onSelect: ({project}) => project.saveThrottled(),
            }));
        },
    };
}
