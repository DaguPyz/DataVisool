/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey, type EditorDockPanelProps} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {editorProjectKey} from '@datavisool/sdk/plugin/contracts/editorProject';
import {newProjectDialogKey} from '@datavisool/sdk/plugin/contracts/projectCreation';
import {IconFolder} from '@datavisool/icons';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {globalModalKey} from '@datavisool/sdk/plugin/contracts/globalModal';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';

export function createEditorSubprojectsPlugin(): Plugin {
    return {
        id: 'editor-subprojects',
        name: '子项目',
        description: '在编辑器中管理和切换项目内的子屏。',
        logo: {type: 'icon', name: 'IconFolder'},
        category: 'editor',
        version: '0.1.0',
        requires: [backendRequestKey, globalMessageKey, globalModalKey, editorProjectKey, editorLayoutKey, i18nKey, newProjectDialogKey],
        provides: [],
        activate(context) {
            const NewProjectDialog = context.get(newProjectDialogKey);
            let active = true;
            let accepting = true;
            const tasks = new Set<Promise<unknown>>();
            const pauseHandlers = new Set<() => void>();
            const resumeHandlers = new Set<() => void>();
            const runHandlers = (handlers: Set<() => void>) => {
                for (const handler of handlers) {
                    try { handler(); }
                    catch (error) { console.error('清理子项目面板操作失败', error); }
                }
            };
            const lifecycle = {
                canEdit: () => active && accepting,
                isActive: () => active,
                trackTask<T>(task: Promise<T>): Promise<T> {
                    tasks.add(task);
                    const remove = () => tasks.delete(task);
                    void task.then(remove, remove);
                    return task;
                },
                registerPauseHandlers(onPause: () => void, onResume: () => void) {
                    pauseHandlers.add(onPause);
                    resumeHandlers.add(onResume);
                    return () => { pauseHandlers.delete(onPause); resumeHandlers.delete(onResume); };
                },
            };
            context.onStop({
                pause() {
                    accepting = false;
                    runHandlers(pauseHandlers);
                },
                async prepare() { await Promise.allSettled([...tasks]); },
                cancel() {
                    accepting = true;
                    runHandlers(resumeHandlers);
                },
            });
            context.onDispose(() => {
                active = false;
                accepting = false;
                runHandlers(pauseHandlers);
                pauseHandlers.clear();
                resumeHandlers.clear();
            });
            const Panel = lazy(async () => {
                const {default: SubProject} = await import('./SubProject.tsx');
                return {default: (props: EditorDockPanelProps) => createElement(SubProject, {
                    ...props,
                    lifecycle,
                    globalModal: context.get(globalModalKey),
                    NewProjectDialog,
                })};
            });
            context.onDispose(context.get(editorLayoutKey).registerDockPanel({
                id: 'sub-project', label: '子项目', icon: <IconFolder size={20}/>, order: 60,
                Panel,
            }));
        },
    };
}
