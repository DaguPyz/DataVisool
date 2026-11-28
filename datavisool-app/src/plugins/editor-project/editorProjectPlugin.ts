/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy, Suspense, type ComponentType} from 'react';
import {Return} from '@icon-park/react';
import {observable, runInAction} from 'mobx';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {
    EditorProjectAutoSaveStart, EditorProjectExportRequest, EditorProjectFeature, EditorProjectImportRequest,
    EditorProjectSavePreparation, EditorProjectService,
} from '@datavisool/sdk/plugin/contracts/editorProject';
import type {EditorOverlayContribution, EditorOverlayProps} from '@datavisool/sdk/plugin/contracts/editorShell';
import type {} from '@datavisool/sdk/plugin/contracts/editorCommands';
import type {} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import type {} from '@datavisool/sdk/plugin/contracts/editorShell';
import {ProjectManager} from './project/ProjectManager.ts';
import {createProjectTransferSlot} from './projectTransferSlot.ts';

const overlayIds = [
    'project.project', 'project.canvas', 'project.theme', 'project.global-filter', 'project.release',
] as const;

const withSuspense = (View:ComponentType<EditorOverlayProps>):ComponentType<EditorOverlayProps> => props =>
    createElement(Suspense, {fallback:null}, createElement(View, props));

/** Project editing flows and their UI state belong to this plugin instance. */
export function createEditorProjectPlugin(): Plugin {
    return {
        id: 'editor-project',
        version: '0.1.0',
        requires: ['backendRequest', 'globalMessage', 'designerRuntime', 'editorShell', 'editorCommands', 'editorProjectActions'],
        provides: ['editorProject'],
        activate(context) {
            const {editorShell, editorCommands, globalMessage, editorProjectActions} = context;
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
                icon: createElement(Return, {theme: 'outline', size: 17}),
                isVisible: ({workspace}) => workspace?.read()?.nested === true,
                onSelect: ({workspace}) => { if (canEdit()) workspace?.leaveLoopContainer(); },
            }));

            const ProjectToolbarSettingsView = lazy(() => import('./ProjectToolbarSettings.tsx'));
            context.onDispose(editorShell.registerToolbarItem({
                id: 'project-settings',
                group: 'settings',
                order: 40,
                groupClassName: 'workspace-toolbar-settings',
                dividerClassName: 'workspace-toolbar-settings',
                View: () => createElement(Suspense, {fallback:null}, createElement(ProjectToolbarSettingsView)),
            }));

            const ProjectSettingsOverlay = lazy(async () => {
                const {default: View} = await import('./project/ProjectHdItemImpl.tsx');
                return {default: (props: EditorOverlayProps) => createElement(View, {...props, projectManager, canEdit})};
            });
            const CanvasSettingsOverlay = lazy(async () => {
                const {default: View} = await import('./canvas/CanvasHdConfigImpl.tsx');
                return {default: (props: EditorOverlayProps) => createElement(View, {...props, canEdit})};
            });
            const ThemeSettingsOverlay = lazy(async () => {
                const {default: View} = await import('./theme/ThemeHdItemImpl.tsx');
                return {default: (props: EditorOverlayProps) => createElement(View, {...props, canEdit})};
            });
            const GlobalFilterOverlay = lazy(async () => {
                const {default: View} = await import('./global-filter/GlobalFilterConfigImpl.tsx');
                return {default: (props: EditorOverlayProps) => createElement(View, {...props, canEdit})};
            });
            const ReleaseOverlay = lazy(async () => {
                const {default: View} = await import('./release/ReleaseHdConfigImpl.tsx');
                return {default: (props: EditorOverlayProps) => createElement(View, {...props, canEdit})};
            });
            const overlays: EditorOverlayContribution[] = [
                {id:'project.project', group:'workspace', View:ProjectSettingsOverlay},
                {id:'project.canvas', group:'workspace', View:CanvasSettingsOverlay},
                {id:'project.theme', group:'workspace', View:ThemeSettingsOverlay},
                {id:'project.global-filter', group:'workspace', View:GlobalFilterOverlay},
                {id:'project.release', group:'workspace', View:ReleaseOverlay},
            ];
            overlays.forEach(({id, group, View}) => context.onDispose(editorShell.registerOverlay({
                id,
                group,
                View: withSuspense(View),
            })));

            context.onDispose(editorCommands.register('project.dialog', (signal, dialog, options) => {
                if (signal.aborted || !acceptingWrites) return;
                const id = `project.${dialog}`;
                if (options?.toggle && editorShell.isOverlayOpen(id)) {
                    editorShell.closeOverlay(id);
                } else {
                    editorShell.openOverlay(id);
                }
            }));
            context.onDispose(() => overlayIds.forEach(id => editorShell.closeOverlay(id)));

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
                            }, {
                                isActive: canEdit,
                                close: overlayId => editorShell.closeOverlay(overlayId),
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
            context.provide('editorProject', service);
            context.onDispose(editorShell.registerProject(service));
        },
    };
}
