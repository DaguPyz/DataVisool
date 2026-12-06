/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {designerRuntimeKey, designerWorkspaceChangedKey} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {editorTemplatesKey, editorTemplateCreatedKey, type EditorTemplatesService} from '@datavisool/sdk/plugin/contracts/editorTemplates';
import {editorCanvasKey} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {IconTemplate} from '@datavisool/icons';
import TemplateLibraryStore from './TemplateLibraryStore.ts';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {globalModalKey} from '@datavisool/sdk/plugin/contracts/globalModal';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';

export function createEditorTemplateLibraryPlugin(): Plugin {
    return {
        id: 'editor-template-library',
        name: '模板库',
        description: '在编辑器中浏览、使用和维护可复用的模板。',
        logo: {type: 'icon', name: 'IconTemplate'},
        category: 'editor',
        version: '0.1.0',
        requires: [backendRequestKey, globalMessageKey, globalModalKey, designerRuntimeKey, editorCanvasKey, editorLayoutKey, i18nKey],
        provides: [editorTemplatesKey],
        activate(context) {
            const editorCanvas = context.get(editorCanvasKey);
            const editorLayout = context.get(editorLayoutKey);
            const globalModal = context.get(globalModalKey);
            const globalMessage = context.get(globalMessageKey);
            const templateStore = new TemplateLibraryStore();
            const drafts = new Set<{sceneVersion: number; cancel(): void}>();
            const pendingTasks = new Set<Promise<unknown>>();
            const pauseCleanups = new Set<() => void>();
            let acceptingSaves = true;
            let active = true;
            const lifecycle = {
                isActive: () => active,
                isAccepting: () => active && acceptingSaves,
                trackTask<T>(task: Promise<T>) {
                    pendingTasks.add(task);
                    const remove = () => pendingTasks.delete(task);
                    void task.then(remove, remove);
                    return task;
                },
                registerPauseCleanup(cleanup: () => void) {
                    if (!active) {
                        return () => undefined;
                    }
                    pauseCleanups.add(cleanup);
                    if (!acceptingSaves) {
                        try { cleanup(); }
                        catch (error) { console.error('清理模板库交互失败', error); }
                    }
                    return () => { pauseCleanups.delete(cleanup); };
                },
            };
            const runPauseCleanups = () => {
                for (const cleanup of [...pauseCleanups]) {
                    try { cleanup(); }
                    catch (error) { console.error('清理模板库交互失败', error); }
                }
            };

            const registerDraft = (sceneVersion: number, cancel: () => void) => {
                const draft = {sceneVersion, cancel};
                drafts.add(draft);
                return () => { drafts.delete(draft); };
            };
            const cancelStaleDrafts = () => {
                for (const draft of [...drafts]) {
                    if (!editorCanvas.isSceneActive(draft.sceneVersion)) draft.cancel();
                }
            };

            context.onStop({
                pause() {
                    acceptingSaves = false;
                    runPauseCleanups();
                },
                async prepare() {
                    await Promise.allSettled([...pendingTasks]);
                },
                cancel() {
                    acceptingSaves = true;
                },
            });
            context.onDispose(() => {
                acceptingSaves = false;
                active = false;
                for (const draft of [...drafts]) draft.cancel();
                runPauseCleanups();
                pauseCleanups.clear();
                templateStore.dispose();
            });
            context.onDispose(context.on(editorTemplateCreatedKey, () => templateStore.refresh()));
            context.onDispose(context.on(designerWorkspaceChangedKey, cancelStaleDrafts));
            const templates: EditorTemplatesService = {
                async saveSelectionAsTemplate(snapshot) {
                    const {sceneVersion} = snapshot;
                    if (!acceptingSaves || !editorCanvas.isSceneActive(sceneVersion)) return;
                    const {saveSelectionTemplate} = await import('./saveSelectionTemplate.tsx');
                    if (!acceptingSaves || !editorCanvas.isSceneActive(sceneVersion)) return;

                    await saveSelectionTemplate({
                        globalModal,
                        globalMessage,
                        snapshot,
                        isSceneActive: version => editorCanvas.isSceneActive(version),
                        isAccepting: () => acceptingSaves,
                        isActive: () => active,
                        trackTask: lifecycle.trackTask,
                        registerDraft,
                        emitCreated: () => context.emit(editorTemplateCreatedKey, undefined),
                    });
                },
            };
            context.provide(editorTemplatesKey, templates);
            context.onDispose(editorLayout.registerDockPanel({
                id: 'template-lib', label: '模板库', icon: <IconTemplate size={20}/>, order: 40,
                Panel: lazy(async () => {
                    const {default: TemplateLib} = await import('./TemplateLib.tsx');
                    return {default: props => <TemplateLib {...props} canvas={editorCanvas} store={templateStore} lifecycle={lifecycle} globalModal={globalModal}/>};
                }),
            }));
        },
    };
}
