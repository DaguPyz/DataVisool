/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {flushSync} from 'react-dom';
import {IconNetwork} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {editorBlueprintLayoutKey} from '@datavisool/sdk/plugin/contracts/editorBlueprintLayout';
import {editorCanvasKey} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import {editorProjectActionsKey} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import {editorShortcutsKey, SHORTCUT_ACTION_IDS} from '@datavisool/sdk/plugin/contracts/editorShortcuts';
import {editorToolbarKey} from '@datavisool/sdk/plugin/contracts/editorToolbar';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {editorShellKey} from '@datavisool/sdk/plugin/contracts/editorShell';
import {designerRuntimeKey, designerWorkspaceChangedKey} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {designerBlueprintChangedKey} from '@datavisool/sdk/plugin/contracts/designerBlueprint';
import type {EditorBlueprintSession} from './session/EditorBlueprintSession.ts';
import {contextMenuKey} from '@datavisool/sdk/plugin/contracts/contextMenu';
import {editorHistoryKey} from '@datavisool/sdk/plugin/contracts/editorHistory';
import {createProjectDialog, type ProjectDialogProps} from '@/shared/designer/createProjectDialog.tsx';

export function createEditorBlueprintPlugin(): Plugin {
    return {
        id: 'editor-blueprint',
        name: '蓝图编辑器',
        description: '提供可放置和连线节点的蓝图编辑界面。',
        logo: {type: 'icon', name: 'IconNetwork'},
        category: 'editor',
        version: '0.1.0',
        requires: [designerRuntimeKey, editorCanvasKey, editorLayoutKey, editorShellKey, editorBlueprintLayoutKey, contextMenuKey, editorHistoryKey, editorProjectActionsKey],
        runtimeRequires: [editorShortcutsKey, editorToolbarKey],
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
            const BlueprintDialog = lazy(async () => {
                const [{EditorBlueprintOverlay}, {BlueprintNodeRegistryProvider}] = await Promise.all([
                    import('./session/EditorBlueprintOverlay.tsx'),
                    import('./node/BlueprintNodeRegistryContext.tsx'),
                ]);
                if (!active) return {default: () => null};
                const registry = await designerRuntime.prepareBlueprintNodes();
                return {
                    default: (props: ProjectDialogProps) => active ? (
                        <BlueprintNodeRegistryProvider registry={registry}>
                            <EditorBlueprintOverlay {...props} history={editorHistory} editorLayout={editorLayout} contextMenus={contextMenu}
                                                    registry={registry} Layout={Layout} onSession={setActiveSession}/>
                        </BlueprintNodeRegistryProvider>
                    ) : null,
                };
            });
            const blueprintDialog = createProjectDialog(BlueprintDialog, () => active && accepting);
            context.onDispose(context.get(editorShellKey).registerProjectView({id: 'blueprint', View: blueprintDialog.View}));
            context.onStop({
                pause() { accepting = false; activeSession?.pause(); },
                cancel() { if (active) { accepting = true; activeSession?.resume(); } },
                withdraw() {
                    // Finish unmounting the layout before its provider can be stopped.
                    if (blueprintDialog.isOpen()) flushSync(() => blueprintDialog.close());
                },
            });
            const closeBlueprint = () => {
                const session = activeSession;
                activeSession = undefined;
                blueprintDialog.close();
                session?.dispose();
            };
            const openBlueprint = () => {
                if (!blueprintDialog.open()) return;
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
            context.onRuntimeService(editorToolbarKey, toolbar => toolbar.registerButton({
                id: 'blueprint',
                group: 'scene',
                order: 31,
                label: '打开蓝图编辑器',
                title: '蓝图',
                icon: <IconNetwork size={19}/>,
                onClick: openBlueprint,
            }));
            const deleteBlueprintSelection = () => {
                if (!active || !accepting || !blueprintDialog.isOpen()) return;
                const session = activeSession;
                if (!session || !session.isActive()) return;
                session.deleteSelection();
            };
            context.onRuntimeService(editorShortcutsKey, shortcuts => shortcuts.registerHandler(SHORTCUT_ACTION_IDS.DELETE, deleteBlueprintSelection));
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
