/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy, useSyncExternalStore} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {newProjectDialogKey, projectCreationKey, type NewProjectFormData} from '@datavisool/sdk/plugin/contracts/projectCreation';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {uiKey} from '@datavisool/sdk/plugin/contracts/ui';
import {createProject} from '@/api/engineering/createProject.ts';
import {LocalizedText} from '@datavisool/ui/basic';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';

const NewProjectDialog = lazy(() => import('./NewProjectDialog.tsx'));
const maxProjectId = '9223372036854775807';

function isProjectId(id: unknown): id is string {
    if (typeof id !== 'string' || !/^[1-9]\d*$/.test(id)) return false;
    return id.length < maxProjectId.length || (id.length === maxProjectId.length && id <= maxProjectId);
}

interface CreationDialog {
    readonly key: number;
    finish(projectId: string | null): void;
}

/**
 * 为工作台入口提供新建项目弹框，校验和提交创建请求，成功后返回项目 ID。
 * @pluginDocs
 */
export function createProjectCreationPlugin(): Plugin {
    return {
        id: 'project-creation',
        name: '创建项目',
        description: '提供新建项目表单和创建后的跳转流程。',
        logo: {type: 'icon', name: 'IconPlusCircle'},
        category: 'workbench',
        version: '0.1.0',
        requires: [backendRequestKey, globalMessageKey, uiKey],
        provides: [projectCreationKey, newProjectDialogKey],
        activate(context) {
            const backendRequest = context.get(backendRequestKey);
            const globalMessage = context.get(globalMessageKey);
            const ui = context.get(uiKey);
            const pending = new Set<Promise<string | null>>();
            const listeners = new Set<() => void>();
            let accepting = true;
            let nextDialogKey = 0;
            let dialog: CreationDialog | null = null;

            const subscribe = (listener: () => void) => {
                listeners.add(listener);
                return () => { listeners.delete(listener); };
            };
            const getDialog = () => dialog;
            const setDialog = (current: CreationDialog | null) => {
                dialog = current;
                for (const listener of listeners) listener();
            };

            async function submit(current: CreationDialog, {name, des, width, height}: NewProjectFormData) {
                if (!accepting || dialog !== current) return;
                const request = createProject(backendRequest, {name, des, dataJson: JSON.stringify({canvasManager: {width, height}})});
                pending.add(request);
                try {
                    const id = await request;
                    if (dialog !== current) return;
                    if (isProjectId(id)) current.finish(id);
                    else void globalMessage.error(<LocalizedText source="创建失败"/>);
                } catch {
                    if (dialog === current) void globalMessage.error(<LocalizedText source="创建失败"/>);
                } finally {
                    pending.delete(request);
                }
            }

            function Overlay() {
                const current = useSyncExternalStore(subscribe, getDialog);
                return current && <NewProjectDialog key={current.key} visible onCancel={() => current.finish(null)}
                                                   onOk={data => submit(current, data)}/>;
            }

            const overlay = ui.registerOverlay({id: 'project-creation', View: Overlay});
            context.onDispose(overlay.dispose);
            context.onDispose(() => {
                accepting = false;
                dialog?.finish(null);
                listeners.clear();
            });
            context.onStop({
                pause() { accepting = false; },
                async prepare() { await Promise.allSettled(pending); },
                cancel() { accepting = true; },
            });

            context.provide(newProjectDialogKey, NewProjectDialog);
            context.provide(projectCreationKey, {
                open(signal) {
                    if (!accepting || dialog || signal?.aborted) return Promise.resolve(null);
                    return new Promise(resolve => {
                        const cancel = () => current.finish(null);
                        const current: CreationDialog = {
                            key: ++nextDialogKey,
                            finish(projectId) {
                                if (dialog !== current) return;
                                signal?.removeEventListener('abort', cancel);
                                setDialog(null);
                                resolve(projectId);
                            },
                        };
                        signal?.addEventListener('abort', cancel, {once: true});
                        setDialog(current);
                    });
                },
            });
        },
    };
}
