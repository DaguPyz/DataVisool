/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {agentModelsKey, agentToolsKey} from '@datavisool/sdk/plugin/contracts/agent';
import {AgentToolRegistry, ReviewSessions} from './ReviewSessions.ts';
import {lazy} from 'react';
import {observable, runInAction} from 'mobx';
import {observer} from 'mobx-react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorCanvasKey, editorAiDraftChangedKey, type EditorAiEditingSession} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import {designerRuntimeKey, designerWorkspaceChangedKey} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {editorLayoutKey, type EditorDockPanelProps} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {editorShortcutsKey, SHORTCUT_ACTION_IDS} from '@datavisool/sdk/plugin/contracts/editorShortcuts';
import type {DesignerWorkspaceIdentity} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {IconBrain} from '@datavisool/icons';
import {AiDrivenProgressTerminalStore} from './AiDrivenProgressTerminalStore.ts';
import type {createAiDrivenWebEffectBridge} from './AiDrivenWebEffectBridge.ts';
import type {IAiDrivenTaskEvent} from './types/AiDrivenTaskSubmitTypes.ts';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {globalModalKey} from '@datavisool/sdk/plugin/contracts/globalModal';
import {designerCatalogKey} from '@datavisool/sdk/plugin/contracts/designerCatalog';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';

const panelId = 'assistant';

interface PausedDraftView {
    readonly session: EditorAiEditingSession;
    readonly sceneIdentity: object;
    readonly sceneVersion: number;
    readonly scope: DesignerWorkspaceIdentity;
}

const sameWorkspace = (left: DesignerWorkspaceIdentity | undefined, right: DesignerWorkspaceIdentity | undefined) => Boolean(left && right
    && left.rootId === right.rootId && left.activeId === right.activeId && left.nested === right.nested
    && JSON.stringify(left.loopPath ?? []) === JSON.stringify(right.loopPath ?? []));

export function createEditorAiPlugin(): Plugin {
    return {
        id: 'editor-ai',
        name: '编辑器AI助手',
        description: '在编辑器中提供 AI 助手，辅助处理设计项目。',
        logo: {type: 'icon', name: 'IconBrain'},
        category: 'editor',
        version: '0.1.0',
        requires: [agentModelsKey, backendRequestKey, globalMessageKey, globalModalKey, designerRuntimeKey, editorCanvasKey, designerCatalogKey, editorLayoutKey, i18nKey],
        runtimeRequires: [editorShortcutsKey],
        provides: [agentToolsKey],
        activate(context) {
            const reviews = new ReviewSessions(context.get(editorCanvasKey));
            const tools = new AgentToolRegistry();
            context.provide(agentToolsKey, tools);
            let active = true;
            let accepting = true;
            let generation = 0;
            let bridge: ReturnType<typeof createAiDrivenWebEffectBridge> | undefined;
            let pendingBridge: Promise<ReturnType<typeof createAiDrivenWebEffectBridge>> | undefined;
            const terminal = new AiDrivenProgressTerminalStore(context.get(i18nKey));
            let pausedDraftView: PausedDraftView | undefined;
            const prepareBridge = () => {
                if (!active || !accepting) return Promise.reject(new DOMException('AI 插件已暂停或停止。', 'AbortError'));
                if (bridge) return Promise.resolve(bridge);
                if (pendingBridge) return pendingBridge;
                const requestGeneration = generation;
                const request = Promise.all([
                    context.get(designerCatalogKey).prepare(), import('./AiDrivenWebEffectBridge.ts'),
                ]).then(([catalog, {createAiDrivenWebEffectBridge}]) => {
                    if (!active || !accepting || generation !== requestGeneration)
                        throw new DOMException('AI 插件的准备请求已失效。', 'AbortError');
                    return bridge = createAiDrivenWebEffectBridge({reviews, tools, canvas: context.get(editorCanvasKey), catalog, terminal, globalModal: context.get(globalModalKey)});
                }).finally(() => { if (pendingBridge === request) pendingBridge = undefined; });
                pendingBridge = request;
                return request;
            };
            const onTaskEvent = async (event: IAiDrivenTaskEvent) => {
                const requestGeneration = generation;
                try { await (await prepareBridge()).handleEvent(event); }
                catch (error) {
                    if ((error as Error)?.name === 'AbortError' || !active || !accepting || generation !== requestGeneration) return;
                    terminal.appendLog({level: 'error', message: error instanceof Error ? error.message : String(error)});
                }
            };
            const draftState = observable.box<{session?: EditorAiEditingSession; revision: number}>({revision: 0}, {deep: false});
            const setDraftState = (state: {session?: EditorAiEditingSession; revision: number}) =>
                runInAction(() => draftState.set(state));
            context.onDispose(context.on(editorAiDraftChangedKey, change => {
                if (!accepting) return;
                const session = bridge?.readDraftSession(change.scope, change.sceneVersion);
                if (session?.sceneIdentity !== change.sceneIdentity) return;
                setDraftState({session, revision: change.revision ?? 0});
            }));
            context.onDispose(context.on(designerWorkspaceChangedKey, () => {
                reviews.clear();
                try { bridge?.invalidateInactiveScopes(); }
                finally {
                    pausedDraftView = undefined;
                    setDraftState({revision: 0});
                }
            }));
            context.onDispose(async () => {
                reviews.clear();
                active = false;
                accepting = false;
                pausedDraftView = undefined;
                setDraftState({revision: 0});
                generation++;
                pendingBridge = undefined;
                const current = bridge;
                bridge = undefined;
                try { await current?.withdraw(); }
                finally { terminal.reset(); }
            });
            context.onStop({
                pause() {
                    accepting = false;
                    generation++;
                    pendingBridge = undefined;
                    bridge?.pause();
                    const workspace = context.get(editorCanvasKey).readAiWorkspace();
                    const currentSession = workspace
                        ? bridge?.readDraftSession(workspace.scope, workspace.sceneVersion)
                        : undefined;
                    const session = currentSession ?? draftState.get().session;
                    const draft = session?.isActive() ? session.readDraft() : undefined;
                    pausedDraftView = workspace && session && draft && session.isActive()
                        && session.sceneVersion === workspace.sceneVersion
                        && sameWorkspace(session.scope, workspace.scope)
                        ? {session, sceneIdentity: session.sceneIdentity, sceneVersion: workspace.sceneVersion, scope: workspace.scope}
                        : undefined;
                    terminal.setInlineHostAvailable(false);
                    setDraftState({revision: 0});
                },
                prepare() { return bridge?.prepareStop(); },
                cancel() {
                    if (!active) return;
                    accepting = true;
                    bridge?.cancelStop();
                    terminal.setInlineHostAvailable(true);
                    const paused = pausedDraftView;
                    pausedDraftView = undefined;
                    const workspace = context.get(editorCanvasKey).readAiWorkspace();
                    const session = workspace
                        ? bridge?.readDraftSession(workspace.scope, workspace.sceneVersion)
                        : undefined;
                    const draft = session?.isActive() ? session.readDraft() : undefined;
                    if (paused && workspace && session === paused.session && draft
                        && session.sceneIdentity === paused.sceneIdentity
                        && session.sceneVersion === paused.sceneVersion
                        && workspace.sceneVersion === paused.sceneVersion
                        && sameWorkspace(workspace.scope, paused.scope)
                        && sameWorkspace(session.scope, paused.scope))
                        setDraftState({session, revision: draft.revision});
                },
                withdraw() {
                    pausedDraftView = undefined;
                    setDraftState({revision: 0});
                    return bridge?.withdraw();
                },
            });
            const openAssistant = () => {
                if (active && accepting) context.get(editorLayoutKey).openDockPanel(panelId);
            };
            context.onRuntimeService(editorShortcutsKey, shortcuts => shortcuts.registerHandler(SHORTCUT_ACTION_IDS.OPEN_AI_CONSOLE, openAssistant));
            context.onDispose(context.get(editorLayoutKey).registerDockPanel({
                id: panelId, group: 'tools', order: 70, presentation: 'floating',
                label: 'Agent 工作台', title: 'Agent 工作台（Ctrl + Alt + A / Command + Option + A）',
                icon: <IconBrain size={20}/>,
                Panel: lazy(async () => {
                    const {default: AiDrivenBar} = await import('./AiDrivenBar.tsx');
                    return {default: ({open = true, onClose}: EditorDockPanelProps) =>
                        <AiDrivenBar builtinNames={async () => (await prepareBridge()).builtinNames} reviews={reviews} tools={tools} models={context.get(agentModelsKey)} globalMessage={context.get(globalMessageKey)} open={open} onClose={onClose} canvas={context.get(editorCanvasKey)} terminal={terminal} i18n={context.get(i18nKey)} onTaskEvent={onTaskEvent}/>};
                }),
            }));
            const DraftCanvas = lazy(async () => {
                const {default: AiLayerDraftCanvas} = await import('./AiLayerDraftCanvas.tsx');
                return {default: observer(() => {
                    const state = draftState.get();
                    return <AiLayerDraftCanvas session={state.session} revision={state.revision}/>;
                })};
            });
            context.onDispose(context.get(editorLayoutKey).registerView('canvasDraft', DraftCanvas));
            context.onDispose(() => { active = false; accepting = false; generation++; pendingBridge = undefined; });
        },
    };
}
