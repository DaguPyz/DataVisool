/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy, Suspense} from 'react';
import type {ComponentType} from 'react';
import {observable, reaction, runInAction} from 'mobx';
import {observer} from 'mobx-react';
import {Loading} from '@datavisool/ui';
import type {Plugin} from '@datavisool/sdk/plugin';
import {isEditorRegionName, type EditorLayoutApi, type EditorRegionCandidate, type EditorRegionRule} from '@datavisool/sdk/plugin/contracts/editorLayout';
import type {EditorCanvasContribution, EditorDockPanel, EditorOverlayContribution, EditorProjectContribution, EditorProjectMenuItem, EditorRegionProps, EditorShellService, EditorToolbarItem, EditorViews, EditorSidePanel} from '@datavisool/sdk/plugin/contracts/editorShell';
import type {ShortcutActionId} from '@datavisool/sdk/plugin/contracts/editorShortcuts';
import {layoutResolvedKey} from '@datavisool/sdk/plugin/contracts/layout';
import {DesignerMode} from '@datavisool/sdk/types';
import {createCommandRegistry} from './commandRegistry.ts';
import {DesignerDockState} from './dock/DesignerDockState.ts';
import type {OpenEditorOverlay} from './OpenEditorOverlay.ts';

interface ViewProvider<T> {
    readonly view: T;
    readonly candidate?: EditorRegionCandidate;
}

type ViewProviders = {[K in keyof EditorViews]?: ReadonlyMap<string | undefined, ViewProvider<EditorViews[K]>>};

function readCandidate(slot: keyof EditorViews, registration?: string | EditorRegionCandidate): EditorRegionCandidate | undefined {
    if (registration === undefined) return undefined;
    const candidate = typeof registration === 'string' ? {pluginId: registration, priority: 0} : registration;
    if (!isEditorRegionName(slot) || typeof candidate?.pluginId !== 'string'
        || !candidate.pluginId.trim() || !Number.isFinite(candidate.priority)) {
        throw new Error(`Invalid candidate for editor slot '${slot}'. A plugin ID and finite priority are required.`);
    }
    return Object.freeze({...candidate});
}

function regionPriority(candidate?: EditorRegionCandidate, rule?: EditorRegionRule): number {
    if (!candidate) return 0;
    if (rule) {
        try {
            const priority = rule(candidate);
            if (Number.isFinite(priority)) return priority;
        } catch {
            // A failed layout rule leaves this candidate at its declared priority.
        }
    }
    return candidate.priority;
}

function selectRegionView<T>(providers: Iterable<ViewProvider<T>>, rule?: EditorRegionRule): T | undefined {
    let winner: ViewProvider<T> | undefined;
    let highestPriority = -Infinity;
    for (const provider of providers) {
        const priority = regionPriority(provider.candidate, rule);
        const pluginId = provider.candidate?.pluginId ?? '';
        if (priority > highestPriority || (priority === highestPriority && pluginId < (winner?.candidate?.pluginId ?? ''))) {
            winner = provider;
            highestPriority = priority;
        }
    }
    return winner?.view;
}

const once = (cleanup: () => void) => {
    let withdrawn = false;
    return () => {
        if (withdrawn) return;
        withdrawn = true;
        cleanup();
    };
};

/** 注册主编辑器页面并装配编辑功能。 */
export function createEditorShellPlugin(): Plugin {
    return {
        id: 'editor-shell',
        version: '0.1.0',
        requires: ['designerRuntime', 'layout', 'router'],
        provides: ['editorShell', 'editorCommands'],
        activate(context) {
            const {designerRuntime, layout, router} = context;
            let active = true;
            let accepting = true;
            let panelOrder = 0;
            const nextPanelOpenOrder = () => ++panelOrder;
            const designerLeftStore = new DesignerDockState(nextPanelOpenOrder);
            const assertAccepting = () => {
                if (!active || !accepting) throw new Error('The editor shell is stopping.');
            };
            context.onStop({
                pause() { accepting = false; designerLeftStore.pause(); },
                cancel() { if (active) { accepting = true; designerLeftStore.resume(); } },
            });
            const projectEditor = observable.box<ComponentType<{id: string}> | undefined>(undefined, {deep: false});
            const panels = observable.map<string, EditorDockPanel>(undefined, {deep: false});
            const sidePanels = observable.map<string, EditorSidePanel>(undefined, {deep: false});
            const isDockedPanelOpen = () => designerLeftStore.panelOpen
                && panels.get(designerLeftStore.activeModule)?.presentation !== 'floating';
            const enforceSidePanels = () => {
                if (!active || window.innerWidth > 959) return;
                const open = [{
                    side: 'left',
                    open: isDockedPanelOpen(),
                    order: designerLeftStore.panelOpenOrder,
                    close: designerLeftStore.closePanel,
                }, ...[...sidePanels.values()].map(panel => ({...panel.readState(), side: panel.side, close: panel.close}))]
                    .filter(panel => panel.open).sort((a, b) => b.order - a.order);
                const newest = open[0];
                if (newest) for (const panel of open.slice(1)) {
                    if (panel.side !== newest.side) panel.close(false);
                }
            };
            context.onDispose(reaction(
                () => [isDockedPanelOpen(), designerLeftStore.panelOpenOrder,
                    ...[...sidePanels.values()].map(panel => panel.readState())],
                enforceSidePanels,
            ));
            window.addEventListener('resize', enforceSidePanels);
            context.onDispose(() => window.removeEventListener('resize', enforceSidePanels));
            const views = observable.box<ViewProviders>({}, {deep: false});
            const regionRules = observable.box<EditorLayoutApi['regionRules']>(undefined, {deep: false});
            context.onDispose(context.on(layoutResolvedKey, ({sceneId}) => {
                if (sceneId === 'editor') runInAction(() => regionRules.set(layout.resolveLayout('editor').regionRules));
            }));
            const overlays = observable.map<string, EditorOverlayContribution>(undefined, {deep: false});
            const openOverlays = observable.map<string, OpenEditorOverlay>(undefined, {deep: false});
            let nextOverlayInstance = 0;
            const toolbar = observable.map<string, EditorToolbarItem>(undefined, {deep: false});
            const projectMenu = observable.map<string, EditorProjectMenuItem>(undefined, {deep: false});
            const shortcutHints = observable.box<((id: ShortcutActionId) => readonly string[] | undefined) | undefined>(undefined, {deep: false});
            const commands = createCommandRegistry();
            context.provide('editorCommands', commands.service);
            context.onDispose(commands.dispose);
            context.onDispose(() => {
                active = false;
                accepting = false;
                designerLeftStore.dispose();
                runInAction(() => {
                    projectEditor.set(undefined);
                    panels.clear();
                    sidePanels.clear();
                    views.set({});
                    regionRules.set(undefined);
                    overlays.clear();
                    openOverlays.clear();
                    toolbar.clear();
                    projectMenu.clear();
                    shortcutHints.set(undefined);
                });
            });
            const shell: EditorShellService = {
                readDockState: () => ({
                    activePanelId: designerLeftStore.activeModule,
                    open: designerLeftStore.panelOpen,
                }),
                closeDockPanel: designerLeftStore.closePanel,
                consumeDockFocusRestore: designerLeftStore.consumeDockFocusRestore,
                readDockPanels: () => [...panels.values()].sort((a, b) => a.order - b.order),
                readToolbarItems: () => [...toolbar.values()].sort((a, b) => a.order - b.order),
                readProjectMenuItems: () => [...projectMenu.values()].sort((a, b) => a.order - b.order),
                readView<K extends keyof EditorViews>(slot: K): EditorViews[K] | undefined {
                    const providers = views.get()[slot];
                    if (!providers?.size) return undefined;
                    if (!isEditorRegionName(slot)) return providers.get(undefined)?.view;
                    return selectRegionView(providers.values(), regionRules.get()?.[slot]);
                },
                registerProject(contribution: EditorProjectContribution) {
                    assertAccepting();
                    if (projectEditor.get()) throw new Error('An editor project is already registered.');
                    const Editor = lazy(async () => {
                        const [{default: Designer}, createSession, projectFeature] = await Promise.all([
                            import('./Designer.tsx'),
                            designerRuntime.prepare(DesignerMode.EDIT),
                            contribution.prepare(),
                        ]);
                        if (!active || projectEditor.get() !== Editor) throw new Error('The editor project was withdrawn.');
                        const editorLayout = layout.resolveLayout('editor');
                        return {
                            default: ({id}: {id: string}) =>
                                <Designer key={id} id={id} layout={editorLayout} createSession={createSession} projectFeature={projectFeature}
                                          getOverlays={getOverlays} shell={shell} commands={commands.service}
                                          returnHome={() => router.navigate('/home')}/>,
                        };
                    });
                    projectEditor.set(Editor);
                    return once(() => {
                        if (projectEditor.get() === Editor) projectEditor.set(undefined);
                    });
                },
                registerCanvas({Canvas}: EditorCanvasContribution, candidate) {
                    return shell.registerView('canvas', observer((props: EditorRegionProps) => {
                        const Draft = shell.readView('canvasDraft');
                        return <Canvas {...props} overlay={Draft && <Suspense><Draft/></Suspense>}/>;
                    }), candidate);
                },
                registerDockPanel(panel) {
                    assertAccepting();
                    if (panels.has(panel.id)) throw new Error(`Editor panel '${panel.id}' is already registered.`);
                    runInAction(() => panels.set(panel.id, panel));
                    return once(() => {
                        if (panels.get(panel.id) !== panel) return;
                        runInAction(() => {
                            if (designerLeftStore.activeModule === panel.id) designerLeftStore.closePanel(false);
                            panels.delete(panel.id);
                        });
                    });
                },
                registerView(slot, view, registration) {
                    assertAccepting();
                    const candidate = readCandidate(slot, registration);
                    const pluginId = candidate?.pluginId;
                    const providers = new Map(views.get()[slot]);
                    if (providers.has(pluginId)) {
                        const source = pluginId === undefined ? '' : ` from plugin '${pluginId}'`;
                        throw new Error(`Editor slot '${slot}'${source} is already registered.`);
                    }
                    const provider = {view, candidate};
                    providers.set(pluginId, provider);
                    runInAction(() => views.set({...views.get(), [slot]: providers}));
                    return once(() => runInAction(() => {
                        const current = views.get()[slot];
                        if (!current || current.get(pluginId) !== provider) return;
                        const remaining = new Map(current);
                        remaining.delete(pluginId);
                        views.set({...views.get(), [slot]: remaining});
                        if (slot === 'dock' && !shell.readView('dock') && isDockedPanelOpen()) designerLeftStore.closePanel(false);
                    }));
                },
                registerOverlay(overlay) {
                    assertAccepting();
                    if (overlays.has(overlay.id)) throw new Error(`Editor overlay '${overlay.id}' is already registered.`);
                    overlays.set(overlay.id, overlay);
                    return once(() => {
                        if (overlays.get(overlay.id) !== overlay) return;
                        runInAction(() => {
                            openOverlays.delete(overlay.id);
                            overlays.delete(overlay.id);
                        });
                    });
                },
                openOverlay(id) {
                    if (!active || !accepting) return false;
                    const overlay = overlays.get(id);
                    if (!overlay) return false;
                    if (openOverlays.has(id)) return true;
                    runInAction(() => {
                        const group = overlay.group ?? overlay.id;
                        for (const [currentId, current] of openOverlays) {
                            if ((current.group ?? currentId) === group) openOverlays.delete(currentId);
                        }
                        const opened: OpenEditorOverlay = {
                            ...overlay,
                            instanceId: nextOverlayInstance++,
                            onClose() {
                                runInAction(() => {
                                    if (openOverlays.get(id) === opened) openOverlays.delete(id);
                                });
                            },
                        };
                        openOverlays.set(id, opened);
                    });
                    return true;
                },
                closeOverlay(id) { runInAction(() => openOverlays.delete(id)); },
                isOverlayOpen(id) { return openOverlays.has(id); },
                registerToolbarItem(item) {
                    assertAccepting();
                    if (toolbar.has(item.id)) throw new Error(`Editor toolbar item '${item.id}' is already registered.`);
                    toolbar.set(item.id, item);
                    return once(() => {
                        if (toolbar.get(item.id) === item) toolbar.delete(item.id);
                    });
                },
                registerProjectMenuItem(item) {
                    assertAccepting();
                    if (projectMenu.has(item.id)) throw new Error(`Editor project menu item '${item.id}' is already registered.`);
                    runInAction(() => projectMenu.set(item.id, item));
                    return once(() => runInAction(() => {
                        if (projectMenu.get(item.id) === item) projectMenu.delete(item.id);
                    }));
                },
                openDockPanel(id, {toggle = false} = {}) {
                    if (!active || !accepting || !shell.hasDockPanel(id)) return false;
                    if (toggle) designerLeftStore.togglePanel(id);
                    else designerLeftStore.setActiveModule(id);
                    return true;
                },
                hasDockPanel(id) {
                    const panel = panels.get(id);
                    return !!panel && (panel.presentation === 'floating' || !!shell.readView('dock'));
                },
                isDockPanelOpen(id) {
                    return active && panels.has(id) && designerLeftStore.panelOpen && designerLeftStore.activeModule === id;
                },
                registerSidePanel(panel) {
                    assertAccepting();
                    if (sidePanels.has(panel.id)) throw new Error(`Editor side panel '${panel.id}' is already registered.`);
                    runInAction(() => sidePanels.set(panel.id, panel));
                    enforceSidePanels();
                    return once(() => {
                        if (sidePanels.get(panel.id) === panel) runInAction(() => sidePanels.delete(panel.id));
                    });
                },
                nextPanelOpenOrder,
                registerShortcutHints(read) {
                    assertAccepting();
                    if (shortcutHints.get()) throw new Error('Editor shortcut hints are already registered.');
                    shortcutHints.set(read);
                    return once(() => {
                        if (shortcutHints.get() === read) shortcutHints.set(undefined);
                    });
                },
                readShortcutHint(id) {
                    const parts = shortcutHints.get()?.(id);
                    return parts && Object.freeze([...parts]);
                },
            };
            context.provide('editorShell', shell);
            const getOverlays = () => [...openOverlays.values()];
            const ProjectRoute = observer(({id}: {id: string}) => {
                const Editor = projectEditor.get();
                return Editor ? <Editor id={id}/> : <Loading/>;
            });
            const routes = router.registerRoutes([{
                id: 'app:designer',
                path: '/designer',
                render: ({location}) => <ProjectRoute id={new URLSearchParams(location.search).get('id') ?? ''}/>,
            }]);
            context.onStop(routes);
            context.onDispose(routes.dispose);
        },
    };
}
