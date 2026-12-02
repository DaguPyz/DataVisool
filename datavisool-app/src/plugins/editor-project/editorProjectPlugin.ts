/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy, Suspense} from 'react';
import {IconReturn} from '@datavisool/icons';
import {observable, runInAction} from 'mobx';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorProjectKey, type EditorProjectAutoSaveStart, type EditorProjectExportRequest, type EditorProjectFeature, type EditorProjectImportRequest, type EditorProjectPublishRequest, type EditorProjectSavePreparation, type EditorProjectService} from '@datavisool/sdk/plugin/contracts/editorProject';
import {editorProjectActionsKey} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {editorShellKey} from '@datavisool/sdk/plugin/contracts/editorShell';
import {editorShortcutsKey, SHORTCUT_ACTION_IDS} from '@datavisool/sdk/plugin/contracts/editorShortcuts';
import {ProjectManager} from './project/ProjectManager.ts';
import {createProjectTransferSlot} from './projectTransferSlot.ts';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {designerRuntimeKey} from '@datavisool/sdk/plugin/contracts/designerRuntime';

/** Project editing flows and their UI state belong to this plugin instance. */
export function createEditorProjectPlugin(): Plugin {
    return {
        id: 'editor-project',
        version: '0.1.0',
        requires: [backendRequestKey, globalMessageKey, designerRuntimeKey, editorShellKey, editorLayoutKey, editorProjectActionsKey],
        optionalRequires: [editorShortcutsKey],
        provides: [editorProjectKey],
        activate(context) {
            const editorLayout = context.get(editorLayoutKey);
            const globalMessage = context.get(globalMessageKey);
            const editorProjectActions = context.get(editorProjectActionsKey);
            let active = true;
            let acceptingWrites = true;
            let preparation: Promise<EditorProjectFeature> | undefined;
            let pendingWrites = Promise.resolve();
            const pendingTasks = new Set<Promise<unknown>>();
            const projectManager = new ProjectManager();
            const pauseCleanups = new Set<() => void>();
            const save = observable.box<EditorProjectSavePreparation | undefined>(undefined, {deep: false});
            let startAutoSave: EditorProjectAutoSaveStart | undefined;
            const imports = createProjectTransferSlot<EditorProjectImportRequest>('import');
            const exports = createProjectTransferSlot<EditorProjectExportRequest>('export');
            const publications = createProjectTransferSlot<EditorProjectPublishRequest, string>('publish');
            const trackTask = <T,>(task: Promise<T>): Promise<T> => {
                pendingTasks.add(task);
                const remove = () => pendingTasks.delete(task);
                void task.then(remove, remove);
                return task;
            };
            const canEdit = () => active && acceptingWrites;
            const assertAccepting = () => {
                if (!canEdit()) throw new Error('The editor project plugin is stopping.');
            };
            const enqueue = <T>(write: () => Promise<T>) => {
                if (!acceptingWrites) return Promise.resolve(undefined);
                const result = pendingWrites.then(write);
                pendingWrites = result.then(() => {}, () => {});
                return result;
            };

            context.onStop({
                pause() {
                    acceptingWrites = false;
                    for (const cleanup of [...pauseCleanups]) {
                        try { cleanup(); }
                        catch (error) { console.error('清理项目工作区操作失败', error); }
                    }
                },
                async prepare() {
                    await pendingWrites;
                    await Promise.allSettled([...pendingTasks]);
                },
                cancel() { acceptingWrites = true; },
            });
            context.onDispose(() => {
                active = false;
                acceptingWrites = false;
                for (const cleanup of [...pauseCleanups]) {
                    try { cleanup(); }
                    catch (error) { console.error('清理项目工作区操作失败', error); }
                }
                pauseCleanups.clear();
            });
            context.onDispose(() => projectManager.destroy());

            context.onDispose(editorProjectActions.registerProjectMenuItem({
                id: 'return-to-project',
                label: '返回主项目',
                order: -40,
                group: 'workspace',
                icon: createElement(IconReturn, {size: 17}),
                isVisible: ({workspace}) => workspace?.read()?.nested === true,
                onSelect: ({workspace}) => { if (canEdit()) workspace?.leaveLoopContainer(); },
            }));

            const ProjectSettingsOverlay = lazy(() => import('./project/ProjectHdItemImpl.tsx'));
            context.onDispose(editorLayout.registerOverlay({
                id: 'project.project',
                group: 'workspace',
                View: ({onClose}) => createElement(Suspense, {fallback: null},
                    createElement(ProjectSettingsOverlay, {onClose, projectManager, canEdit})),
            }));

            const toggleProjectSettings = () => {
                if (!canEdit()) return;
                if (editorLayout.isOverlayOpen('project.project')) editorLayout.closeOverlay('project.project');
                else editorLayout.openOverlay('project.project');
            };
            const shortcuts = context.getOptional(editorShortcutsKey);
            if (shortcuts) context.onDispose(shortcuts.registerHandler(SHORTCUT_ACTION_IDS.TOGGLE_PROJECT_PANEL, toggleProjectSettings));

            const service: EditorProjectService = {
                registerSave(prepareSave) {
                    assertAccepting();
                    if (save.get()) throw new Error('Project save is already registered.');
                    runInAction(() => save.set(prepareSave));
                    return () => runInAction(() => {
                        if (save.get() === prepareSave) save.set(undefined);
                    });
                },
                registerAutoSave(start) {
                    assertAccepting();
                    if (startAutoSave) throw new Error('Project autosave is already registered.');
                    startAutoSave = start;
                    return () => {
                        if (startAutoSave === start) startAutoSave = undefined;
                    };
                },
                registerImport(transfer) {
                    assertAccepting();
                    return imports.register(transfer);
                },
                registerExport(transfer) {
                    assertAccepting();
                    return exports.register(transfer);
                },
                registerPublish(transfer) {
                    assertAccepting();
                    return publications.register(transfer);
                },
                async prepare() {
                    assertAccepting();
                    preparation ??= (async () => {
                        const prepareSave = save.get();
                        const [{createProjectActions}, createSave] = await Promise.all([
                            import('./projectActions.ts'), prepareSave?.(),
                        ]);
                        assertAccepting();
                        return {
                            createActions: (id, project) => createProjectActions(id, project, enqueue, {
                                createSave: createSave && (scope => save.get() === prepareSave ? createSave(scope) : undefined),
                                hasSave: () => save.get() !== undefined,
                                startAutoSave: scope => startAutoSave?.(scope),
                                readImport: imports.read,
                                readExport: exports.read,
                                readPublish: publications.read,
                            }, {
                                isActive: canEdit,
                                close: overlayId => editorLayout.closeOverlay(overlayId),
                                registerPauseCleanup(cleanup) {
                                    pauseCleanups.add(cleanup);
                                    return () => { pauseCleanups.delete(cleanup); };
                                },
                            }, globalMessage, trackTask),
                        };
                    })();
                    return preparation;
                },
            };
            context.provide(editorProjectKey, service);
            context.onDispose(context.get(editorShellKey).registerProject(service));
        },
    };
}
