/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {lazy} from 'react';
import {flushSync} from 'react-dom';
import {ConnectionPointTwo} from '@icon-park/react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import type {} from '@datavisool/sdk/plugin/contracts/editorBlueprintLayout';
import type {} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import type {} from '@datavisool/sdk/plugin/contracts/editorCommands';
import type {} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import type {EditorOverlayProps} from '@datavisool/sdk/plugin/contracts/editorShell';
import {designerWorkspaceChangedKey} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {designerBlueprintChangedKey} from '@datavisool/sdk/plugin/contracts/designerBlueprint';
import type {EditorBlueprintSession} from './session/EditorBlueprintSession.ts';

export function createEditorBlueprintPlugin(): Plugin {
    return {
        id: 'editor-blueprint',
        version: '0.1.0',
        requires: ['designerRuntime', 'editorCanvas', 'editorShell', 'editorCommands', 'editorBlueprintLayout', 'contextMenu', 'editorHistory', 'editorProjectActions'],
        provides: [],
        activate(context) {
            const {designerRuntime, editorCanvas, editorShell, contextMenu, editorHistory, editorProjectActions} = context;
            const {View: Layout} = context.editorBlueprintLayout;
            let active = true;
            let accepting = true;
            let activeSession: EditorBlueprintSession | undefined;
            const setActiveSession = (next: EditorBlueprintSession | undefined, previous?: EditorBlueprintSession) => {
                if (next && !active) { next.dispose(); return; }
                if (next) { activeSession = next; if (!accepting) next.pause(); }
                else if (activeSession === previous) activeSession = undefined;
            };
            const closeOverlay = () => editorShell.closeOverlay('blueprint');
            context.onStop({
                pause() { accepting = false; activeSession?.pause(); },
                cancel() { if (active) { accepting = true; activeSession?.resume(); } },
                withdraw() {
                    // Finish unmounting the layout before its provider can be stopped.
                    if (editorShell.isOverlayOpen('blueprint')) flushSync(closeOverlay);
                },
            });
            const closeBlueprint = () => {
                const session = activeSession;
                activeSession = undefined;
                closeOverlay();
                session?.dispose();
            };
            const overlay = editorShell.registerOverlay({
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
                                <EditorBlueprintOverlay {...props} history={editorHistory} shell={editorShell} contextMenus={contextMenu}
                                                        registry={registry} Layout={Layout} onSession={setActiveSession}/>
                            </BlueprintNodeRegistryProvider>
                        ) : null,
                    };
                }),
            });
            context.onDispose(overlay);
            const openBlueprint = () => {
                if (!active || !accepting || !editorShell.openOverlay('blueprint')) return;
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
                <ConnectionPointTwo theme="outline" size={19}/>
            </button>;
            };
            context.onDispose(editorShell.registerToolbarItem({
                id: 'blueprint',
                group: 'scene',
                order: 31,
                groupClassName: 'workspace-toolbar-secondary',
                dividerClassName: 'workspace-toolbar-secondary',
                View: BlueprintToolbarButton,
            }));
            context.onDispose(context.editorCommands.register('blueprint.open', signal => {
                if (!signal.aborted) openBlueprint();
            }));
            context.onDispose(context.editorCommands.register('blueprint.close', signal => {
                if (active && accepting && !signal.aborted) closeBlueprint();
            }));
            context.onDispose(context.editorCommands.register('blueprint.delete-selection', async signal => {
                if (!active || !accepting || signal.aborted || !editorShell.isOverlayOpen('blueprint')) return;
                const session = activeSession;
                if (!session || !session.isActive()) return;
                session.deleteSelection();
            }));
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
