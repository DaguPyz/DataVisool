/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy, useContext} from 'react';
import {observable, reaction, runInAction} from 'mobx';
import {observer} from 'mobx-react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey, isEditorRegionName, type EditorLayoutApi, type EditorRegionCandidate, type EditorRegionRule, type EditorDockPanel, type EditorLayoutHostProps, type EditorLayoutService, type EditorToolbarItem, type EditorViews, type EditorSidePanel} from '@datavisool/sdk/plugin/contracts/editorLayout';
import type {ShortcutActionId} from '@datavisool/sdk/plugin/contracts/editorShortcuts';
import {SceneLayout} from '@/shared/components/SceneLayout.tsx';
import {DesignerDockState} from './dock/DesignerDockState.ts';
import {layoutKey} from '@datavisool/sdk/plugin/contracts/layout';
import {editorToolbarKey} from '@datavisool/sdk/plugin/contracts/editorToolbar';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {EditorProjectContext} from '@/shared/designer/EditorProjectContext.ts';

const LayoutHost = lazy(() => import('./EditorLayoutHost.tsx'));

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

/**
 * 提供编辑布局的注册接口，保存各功能插件登记的组件，并按选中的布局渲染编辑区域。
 * @pluginDocs
 */
export function createEditorLayoutPlugin(): Plugin {
    return {
        id: 'editor-layout',
        name: '编辑器布局',
        description: '管理编辑器的视图区域、工具栏和面板注册。',
        logo: {type: 'icon', name: 'IconPanels'},
        category: 'editor',
        version: '0.1.0',
        requires: [layoutKey],
        provides: [editorLayoutKey, editorToolbarKey],
        activate(context) {
            const layout = context.get(layoutKey);
            let active = true;
            let accepting = true;
            let panelOrder = 0;
            const nextPanelOpenOrder = () => ++panelOrder;
            const designerLeftStore = new DesignerDockState(nextPanelOpenOrder);
            const assertAccepting = () => {
                if (!active || !accepting) throw new Error('The editor layout is stopping.');
            };
            context.onStop({
                pause() { accepting = false; designerLeftStore.pause(); },
                cancel() { if (active) { accepting = true; designerLeftStore.resume(); } },
            });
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
            const toolbar = observable.map<string, EditorToolbarItem>(undefined, {deep: false});
            const shortcutHints = observable.box<((id: ShortcutActionId) => readonly string[] | undefined) | undefined>(undefined, {deep: false});
            context.onDispose(() => {
                active = false;
                accepting = false;
                designerLeftStore.dispose();
                runInAction(() => {
                    panels.clear();
                    sidePanels.clear();
                    views.set({});
                    toolbar.clear();
                    shortcutHints.set(undefined);
                });
            });
            const editorLayout: EditorLayoutService = {
                View: observer((props: EditorLayoutHostProps) => {
                    const render = (implementation: EditorLayoutApi) =>
                        <LayoutHost {...props} implementation={implementation} service={editorLayout}/>;
                    return props.implementation ? render(props.implementation) :
                        <SceneLayout service={layout} sceneId="editor" projectId={props.project.getProjectId()}>{render}</SceneLayout>;
                }),
                registerLayout(candidate) {
                    assertAccepting();
                    return layout.registerLayout({...candidate, sceneId: 'editor'});
                },
                registerFallback(candidate) {
                    assertAccepting();
                    return layout.registerFallback({...candidate, sceneId: 'editor'});
                },
                readDockState: () => ({
                    activePanelId: designerLeftStore.activeModule,
                    open: designerLeftStore.panelOpen,
                }),
                closeDockPanel: designerLeftStore.closePanel,
                consumeDockFocusRestore: designerLeftStore.consumeDockFocusRestore,
                readDockPanels: () => [...panels.values()].sort((a, b) => a.order - b.order),
                readToolbarItems: () => [...toolbar.values()].sort((a, b) => a.order - b.order),
                readView<K extends keyof EditorViews>(slot: K, implementation?: EditorLayoutApi): EditorViews[K] | undefined {
                    const providers = views.get()[slot];
                    if (!providers?.size) return undefined;
                    if (!isEditorRegionName(slot)) return providers.get(undefined)?.view;
                    if (!implementation) {
                        // Standalone contributors can also inspect their slots before an editor is open.
                        try { implementation = layout.resolveLayout('editor'); } catch { /* Use declared priorities. */ }
                    }
                    return selectRegionView(providers.values(), implementation?.regionRules?.[slot]);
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
                        if (slot === 'dock' && !editorLayout.readView('dock') && isDockedPanelOpen()) designerLeftStore.closePanel(false);
                    }));
                },
                registerToolbarItem(item) {
                    assertAccepting();
                    if (toolbar.has(item.id)) throw new Error(`Editor toolbar item '${item.id}' is already registered.`);
                    runInAction(() => toolbar.set(item.id, item));
                    return once(() => {
                        if (toolbar.get(item.id) === item) runInAction(() => toolbar.delete(item.id));
                    });
                },
                openDockPanel(id, {toggle = false} = {}) {
                    if (!active || !accepting || !editorLayout.hasDockPanel(id)) return false;
                    if (toggle) designerLeftStore.togglePanel(id);
                    else designerLeftStore.setActiveModule(id);
                    return true;
                },
                hasDockPanel(id) {
                    const panel = panels.get(id);
                    return !!panel && (panel.presentation === 'floating' || !!editorLayout.readView('dock'));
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
                    runInAction(() => shortcutHints.set(read));
                    return once(() => {
                        if (shortcutHints.get() === read) runInAction(() => shortcutHints.set(undefined));
                    });
                },
                readShortcutHint(id) {
                    const parts = shortcutHints.get()?.(id);
                    return parts && Object.freeze([...parts]);
                },
            };
            context.provide(editorLayoutKey, editorLayout, {
                registerLayout: 'registration',
                registerFallback: 'registration',
                registerView: 'cleanup',
                registerDockPanel: 'cleanup',
                registerToolbarItem: 'cleanup',
                registerSidePanel: 'cleanup',
                registerShortcutHints: 'cleanup',
            });
            context.provide(editorToolbarKey, {
                registerButton(button) {
                    const {id, group, order, position, label, icon, shortcut} = button;
                    const groupClassName = `workspace-toolbar-${group === 'scene' ? 'secondary' : group}`;
                    return editorLayout.registerToolbarItem({
                        id,
                        group,
                        order,
                        position,
                        groupClassName,
                        dividerClassName: group === 'history' ? `${groupClassName}-divider` : groupClassName,
                        View: observer(function ToolbarIconButton() {
                            const translate = useDataVisoolUITranslate();
                            const buttonContext = {project: useContext(EditorProjectContext)};
                            if (button.isVisible?.() === false) return null;
                            const title = button.title ?? label;
                            const pressed = button.isPressed?.();
                            const hint = shortcut && (editorLayout.readShortcutHint(shortcut)?.join(' + ') || '已禁用');
                            return createElement('button', {
                                type: 'button',
                                className: pressed ? 'workspace-icon-button is-active' : 'workspace-icon-button',
                                'aria-label': translate(label),
                                'aria-pressed': pressed,
                                disabled: button.isDisabled?.(buttonContext),
                                title: hint ? translate(title, {shortcut: translate(hint)}) : translate(title),
                                onClick: () => button.onClick(buttonContext),
                            }, icon);
                        }),
                    });
                },
            }, {registerButton: 'cleanup'});
        },
    };
}
