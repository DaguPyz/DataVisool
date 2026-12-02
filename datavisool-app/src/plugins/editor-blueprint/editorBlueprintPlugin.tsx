/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {lazy} from 'react';
import {flushSync} from 'react-dom';
import {IconNetwork} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {editorBlueprintLayoutKey} from '@datavisool/sdk/plugin/contracts/editorBlueprintLayout';
import {editorCanvasKey} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import {editorProjectActionsKey} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import {editorShortcutsKey, SHORTCUT_ACTION_IDS} from '@datavisool/sdk/plugin/contracts/editorShortcuts';
import {editorLayoutKey, type EditorOverlayProps} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {designerRuntimeKey, designerWorkspaceChangedKey} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {designerBlueprintChangedKey} from '@datavisool/sdk/plugin/contracts/designerBlueprint';
import type {EditorBlueprintSession} from './session/EditorBlueprintSession.ts';
import {contextMenuKey} from '@datavisool/sdk/plugin/contracts/contextMenu';
import {editorHistoryKey} from '@datavisool/sdk/plugin/contracts/editorHistory';

export function createEditorBlueprintPlugin(): Plugin {
    return {
        id: 'editor-blueprint',
        version: '0.1.0',
        requires: [designerRuntimeKey, editorCanvasKey, editorLayoutKey, editorBlueprintLayoutKey, contextMenuKey, editorHistoryKey, editorProjectActionsKey],
        optionalRequires: [editorShortcutsKey],
        provides: [],
        activate(context) {
            const designerRuntime = context.get(designerRuntimeKey);
            const editorCanvas = context.get(editorCanvasKey);
            const editorLayout = context.get(editorLayoutKey);
            const contextMenu = context.get(contextMenuKey);
            const editorHistory = context.get(editorHistoryKey);
            const editorProjectActions = context.get(editorProjectActionsKey);
            const {View: Layout} = context.get(editorBlueprintLayoutKey);
            let active = true;
            let accepting = true;
            let activeSession: EditorBlueprintSession | undefined;
            const setActiveSession = (next: EditorBlueprintSession | undefined, previous?: EditorBlueprintSession) => {
                if (next && !active) { next.dispose(); return; }
                if (next) { activeSession = next; if (!accepting) next.pause(); }
                else if (activeSession === previous) activeSession = undefined;
            };
            const closeOverlay = () => editorLayout.closeOverlay('blueprint');
            context.onStop({
                pause() { accepting = false; activeSession?.pause(); },
                cancel() { if (active) { accepting = true; activeSession?.resume(); } },
                withdraw() {
                    // Finish unmounting the layout before its provider can be stopped.
                    if (editorLayout.isOverlayOpen('blueprint')) flushSync(closeOverlay);
                },
            });
            const closeBlueprint = () => {
                const session = activeSession;
                activeSession = undefined;
                closeOverlay();
                session?.dispose();
            };
            const overlay = editorLayout.registerOverlay({
                id: 'blueprint',
                group: 'workspace',
                View: lazy(async () => {
                    const [{EditorBlueprintOverlay}, {BlueprintNodeRegistryProvider}] = await Promise.all([
                        import('./session/EditorBlueprintOverlay.tsx'),
                        import('./node/BlueprintNodeRegistryContext.tsx'),
                    ]);
                    if (!active) return {default: () => null};
                    const registry = await designerRuntime.prepareBlueprintNodes();
                    return {
                        default: (props: EditorOverlayProps) => active ? (
                            <BlueprintNodeRegistryProvider registry={registry}>
                                <EditorBlueprintOverlay {...props} history={editorHistory} editorLayout={editorLayout} contextMenus={contextMenu}
                                                        registry={registry} Layout={Layout} onSession={setActiveSession}/>
                            </BlueprintNodeRegistryProvider>
                        ) : null,
                    };
                }),
            });
            context.onDispose(overlay);
            const openBlueprint = () => {
                if (!active || !accepting || !editorLayout.openOverlay('blueprint')) return;
                contextMenu.closeAll();
                editorCanvas.select([], 'system');
            };
            context.onDispose(editorProjectActions.registerProjectMenuItem({
                id: 'blueprint-open',
                label: '打开蓝图',
                order: 60,
                group: 'editor-tools',
                onSelect: openBlueprint,
            }));
            const BlueprintToolbarButton = () => {
                const uiTranslate = useDataVisoolUITranslate();
                return <button type="button" className="workspace-icon-button"
                aria-label={uiTranslate("打开蓝图编辑器")} title={uiTranslate("蓝图")}
                onClick={openBlueprint}>
                <IconNetwork size={19}/>
            </button>;
            };
            context.onDispose(editorLayout.registerToolbarItem({
                id: 'blueprint',
                group: 'scene',
                order: 31,
                groupClassName: 'workspace-toolbar-secondary',
                dividerClassName: 'workspace-toolbar-secondary',
                View: BlueprintToolbarButton,
            }));
            const deleteBlueprintSelection = () => {
                if (!active || !accepting || !editorLayout.isOverlayOpen('blueprint')) return;
                const session = activeSession;
                if (!session || !session.isActive()) return;
                session.deleteSelection();
            };
            const shortcuts = context.getOptional(editorShortcutsKey);
            if (shortcuts) context.onDispose(shortcuts.registerHandler(SHORTCUT_ACTION_IDS.DELETE, deleteBlueprintSelection));
            context.onDispose(context.on(designerWorkspaceChangedKey, () => {
                closeBlueprint();
            }));
            context.onDispose(context.on(designerBlueprintChangedKey, event => {
                activeSession?.refreshFromScene(event);
            }));
            context.onDispose(closeBlueprint);
            context.onDispose(() => { active = false; accepting = false; });
        },
    };
}
