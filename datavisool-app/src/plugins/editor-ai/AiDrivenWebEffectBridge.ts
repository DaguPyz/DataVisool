/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {AgentToolHandle, AgentToolsService} from '@datavisool/sdk/plugin/contracts/agent';
import {completeAiDrivenFrontendOperation, steerAiDrivenTask} from './api/AiDrivenTaskApi.ts';
import {runUserInputTool} from './frontend-effect/tools/UserInputTool.ts';
import {aiDrivenDevWarn} from './AiDrivenDevLogger.ts';
import type {IAiDrivenTaskEvent} from './types/AiDrivenTaskSubmitTypes.ts';
import {FrontendEffectClientError, serializeFrontendEffectError} from '@/shared/agent/FrontendEffectClientError.ts';
import type {EditorAiEditingSession, EditorCanvasService} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import type {GlobalModalService} from '@datavisool/sdk/plugin/contracts/globalModal';
import type {DesignerWorkspaceIdentity} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import type {AiDrivenProgressTerminalStore} from './AiDrivenProgressTerminalStore.ts';
import type {ReviewSessions} from './ReviewSessions.ts';

interface AiDrivenWebEffectBridgeDependencies {
    readonly reviews?: ReviewSessions;
    readonly tools: AgentToolsService;
    readonly canvas: EditorCanvasService;
    readonly terminal: AiDrivenProgressTerminalStore;
    readonly globalModal: GlobalModalService;
}

interface TaskWorkspaceScope {
    readonly projectId: string;
    readonly workspace: DesignerWorkspaceIdentity;
    readonly sceneVersion: number;
}

interface TurnResources {
    readonly runId: string;
    readonly scope: DesignerWorkspaceIdentity;
    readonly sceneVersion: number;
    readonly ownerKey: string;
    readonly controller: AbortController;
    shared?: boolean;
    session?: EditorAiEditingSession;
    pending?: Promise<EditorAiEditingSession>;
}

/** Per-activation Web effect bridge. Queues, sessions and abort controllers die with the plugin. */
export function createAiDrivenWebEffectBridge(dependencies: AiDrivenWebEffectBridgeDependencies) {
    const {canvas, tools, terminal, globalModal} = dependencies;
    const activeEffectIds = new Set<string>();
    const effectQueues = new Map<string, {exclusive: Promise<void>; reads: Set<Promise<void>>; pending: number}>();
    const endedRuns = new Set<string>();
    const activeEffectControllers = new Map<string, {controller: AbortController; projectId: string; threadId: string; turnId: string; runId: string}>();
    const turns = new Map<string, TurnResources>();
    const inflight = new Set<Promise<void>>();
    let accepting = true;
    let stopping = false;
    let stopGeneration = 0;

    const runKey = (event: IAiDrivenTaskEvent) => JSON.stringify([event.projectId, event.threadId, event.turnId, event.runId]);
    const turnKey = (event: IAiDrivenTaskEvent) => JSON.stringify([event.projectId, event.threadId, event.turnId]);
    const sameWorkspace = (left: DesignerWorkspaceIdentity | undefined, right: DesignerWorkspaceIdentity) => Boolean(left
        && left.rootId === right.rootId && left.activeId === right.activeId && left.nested === right.nested
        && JSON.stringify(left.loopPath ?? []) === JSON.stringify(right.loopPath ?? []));
    const abortMatchingEffects = (projectId: string, threadId: string, turnId: string, runId: string) => {
        for (const effect of activeEffectControllers.values())
            if (effect.projectId === projectId && effect.threadId === threadId
                && effect.turnId === turnId && effect.runId === runId)
                effect.controller.abort();
    };

    const parseScope = (payload: unknown, event: IAiDrivenTaskEvent): TaskWorkspaceScope => {
        const record = asRecord(payload);
        const agentScope = asRecord(record?.agentScope);
        const rawWorkspace = asRecord(agentScope?.workspaceScope);
        if (!rawWorkspace) {
            throw new FrontendEffectClientError('agent_scope_missing', '此任务没有持久化的工作空间作用域，不能安全读取或修改当前画布', {
                fieldPath: 'agentScope.workspaceScope', actualValue: null,
                expectedValue: {rootId: 'string', activeId: 'string', nested: 'boolean', loopPath: 'string[]'},
            });
        }
        const rootId = text(rawWorkspace.rootId);
        const activeId = text(rawWorkspace.activeId);
        const nested = rawWorkspace.nested;
        const loopPath = rawWorkspace.loopPath == null ? [] : rawWorkspace.loopPath;
        const projectId = text(agentScope?.projectId) || text(event.projectId);
        if (!rootId || !activeId || typeof nested !== 'boolean' || !Array.isArray(loopPath)
            || loopPath.some(id => typeof id !== 'string' || !id.trim()) || !projectId) {
            throw new FrontendEffectClientError('agent_scope_invalid', 'AI 任务工作空间作用域格式无效', {
                fieldPath: 'agentScope.workspaceScope', actualValue: rawWorkspace,
                expectedValue: {rootId: 'string', activeId: 'string', nested: 'boolean', loopPath: 'string[]'},
            });
        }
        const workspace = Object.freeze({rootId, activeId, nested, loopPath: Object.freeze(loopPath.map(id => id.trim()))});
        if (projectId !== text(event.projectId) || rootId !== projectId) {
            throw new FrontendEffectClientError('agent_scope_project_changed', '任务项目作用域与事件项目不匹配', {
                fieldPath: 'agentScope.projectId', actualValue: {projectId, eventProjectId: event.projectId, rootId}, expectedValue: 'same project id',
            });
        }
        const current = canvas.readAiWorkspace();
        if (!sameWorkspace(current?.scope, workspace)) {
            throw new FrontendEffectClientError('agent_scope_workspace_changed', '任务所属工作空间已切换，拒绝访问当前画布', {
                fieldPath: 'agentScope.workspaceScope', actualValue: current?.scope ?? null, expectedValue: workspace,
            });
        }
        return {projectId, workspace, sceneVersion: current!.sceneVersion};
    };

    const currentScopeMatches = (scope: TaskWorkspaceScope) => {
        const current = canvas.readAiWorkspace();
        return scope.projectId === scope.workspace.rootId && sameWorkspace(current?.scope, scope.workspace)
            && current?.sceneVersion === scope.sceneVersion;
    };

    const getTurnResources = (event: IAiDrivenTaskEvent, scope: TaskWorkspaceScope): TurnResources => {
        const key = turnKey(event);
        let resources = turns.get(key);
        if (resources && resources.runId !== event.runId) {
            resources.controller.abort();
            abortMatchingEffects(event.projectId, event.threadId, event.turnId, resources.runId);
            resources.session?.clearDraft(resources.ownerKey);
            if (!resources.shared) resources.session?.dispose();
            turns.delete(key);
            resources = undefined;
        }
        if (resources && (!sameWorkspace(resources.scope, scope.workspace) || resources.sceneVersion !== scope.sceneVersion)) {
            resources.controller.abort();
            abortMatchingEffects(event.projectId, event.threadId, event.turnId, resources.runId);
            if (!resources.shared) resources.session?.dispose();
            turns.delete(key);
            throw new FrontendEffectClientError('agent_scope_changed_within_turn', '同一 AI 任务的工作空间作用域发生变化，已拒绝继续访问画布', {
                fieldPath: 'agentScope.workspaceScope', actualValue: scope.workspace, expectedValue: resources.scope,
            });
        }
        if (!resources) {
            resources = {runId: event.runId, scope: scope.workspace, sceneVersion: scope.sceneVersion,
                ownerKey: key, controller: new AbortController()};
            turns.set(key, resources);
        }
        return resources;
    };

    const prepareSession = async (event: IAiDrivenTaskEvent, request: Record<string, unknown>, signal: AbortSignal) => {
        const scope = parseScope(request, event);
        const resources = getTurnResources(event, scope);
        if (resources.controller.signal.aborted || signal.aborted || !accepting)
            throw Object.assign(new Error('AI editing was stopped'), {name: 'AbortError'});
        if (resources.session?.isActive()) return {scope, resources, session: resources.session};
        if (!resources.pending) {
            const binding = asRecord(request.agentScope);
            resources.shared = binding?.review === true;
            if (resources.shared && !dependencies.reviews) throw new Error('当前环境未挂载画布审查');
            const pending = resources.shared
                ? dependencies.reviews!.bind(event.threadId, event.turnId, binding!)
                : canvas.prepareAiEditing(scope.workspace, resources.controller.signal);
            resources.pending = pending.then(session => {
                if (signal.aborted || !accepting || resources.controller.signal.aborted || !currentScopeMatches(scope) || !session.isActive()) {
                    session.clearDraft(turnKey(event));
                    if (!resources.shared) session.dispose();
                    throw Object.assign(new Error('AI editing workspace changed during setup'), {name: 'AbortError'});
                }
                resources.session = session;
                return session;
            }).finally(() => { resources.pending = undefined; });
        }
        const session = await resources.pending;
        if (signal.aborted || !accepting || !session.isActive() || !currentScopeMatches(scope))
            throw Object.assign(new Error('AI editing workspace changed while preparing the request'), {name: 'AbortError'});
        return {scope, resources, session};
    };

    const completeFailedOperation = async (event: IAiDrivenTaskEvent, operationId: string, error: unknown) => {
        await completeAiDrivenFrontendOperation({
            operationId, status: 'failed', projectId: event.projectId, threadId: event.threadId,
            turnId: event.turnId, runId: event.runId, result: serializeFrontendEffectError(error),
        }, {suppressErrorMessage: true});
    };

    const handleTool = async (event: IAiDrivenTaskEvent, tool: AgentToolHandle | undefined) => {
        const operationId = text(event.payload.operationId);
        if (!operationId || activeEffectIds.has(operationId)) return;
        const operationType = text(event.payload.operationType);
        if (!tool) {
            await completeFailedOperation(event, operationId, new FrontendEffectClientError('tool_not_supported', 'Web 端未注册前端工具：' + operationType, {
                fieldPath: 'operationType', actualValue: operationType, expectedValue: tools.list().map(item => item.name).sort(),
            }));
            return;
        }
        activeEffectIds.add(operationId);
        const controller = new AbortController();
        activeEffectControllers.set(operationId, {controller, projectId: event.projectId, threadId: event.threadId,
            turnId: event.turnId, runId: event.runId});
        try {
            const request = asRecord(event.payload.request) ?? event.payload;
            const {scope, resources, session} = await prepareSession(event, request, controller.signal);
            const input = tool.mutatesCanvas
                ? {...request, operationId: request.operationId ?? operationId,
                    operationFingerprint: request.operationFingerprint ?? event.payload.operationFingerprint}
                : request;
            const view = canvas.createAgentToolSession(session, resources.ownerKey, terminal);
            const result = await tool.execute(input, view, controller.signal, {
                readOnly: asRecord(request.agentScope)?.permission === 'read',
                isActive: () => accepting && session.isActive() && !resources.controller.signal.aborted && currentScopeMatches(scope),
                async approve(title, signal) {
                    const inline = terminal.requestInlineInteraction({kind: 'approval', title: '请求执行 ' + title,
                        message: JSON.stringify(request, null, 2)}, signal);
                    if (inline) return (await inline).action === 'submit';
                    return globalModal.confirmUntilAborted(signal, false, finish => ({
                        title: '批准执行 ' + title + '？', content: JSON.stringify(request), okText: '批准', cancelText: '拒绝',
                        onOk: () => finish(true), onCancel: () => finish(false),
                    }));
                },
            });
            controller.signal.throwIfAborted();
            if (!accepting || !session.isActive() || !currentScopeMatches(scope) || resources.controller.signal.aborted)
                throw new FrontendEffectClientError('agent_scope_changed_after_effect', '任务在执行期间切换工作空间，拒绝提交迟到结果', {
                    fieldPath: 'agentScope.workspaceScope', actualValue: canvas.readAiWorkspace()?.scope ?? null, expectedValue: scope.workspace,
                });
            const record = resources.shared && tool.mutatesCanvas && asRecord(result)
                ? {...asRecord(result), reviewOnly: true, draftRevision: session.readReview()?.revision} as Record<string, unknown>
                : asRecord(result);
            const completion = classifyEffectCompletion(tool.mutatesCanvas === true, record);
            const resultRevision = typeof record?.resultRevision === 'number' || typeof record?.resultRevision === 'string'
                ? record.resultRevision : typeof record?.revision === 'string' ? record.revision : undefined;
            await completeAiDrivenFrontendOperation({
                operationId, status: completion.status, projectId: event.projectId, threadId: event.threadId,
                turnId: event.turnId, runId: event.runId, resultRevision,
                result: completion.partial && record ? {...record, partial: true} : record ?? {value: result},
            }, {suppressErrorMessage: true});
        } catch (error) {
            if (controller.signal.aborted) {
                if (!endedRuns.has(runKey(event)))
                    await completeFailedOperation(event, operationId, new FrontendEffectClientError('effect_cancelled', '前端插件正在停止，画布操作已中止'));
                return;
            }
            await completeFailedOperation(event, operationId, error);
        } finally {
            activeEffectControllers.delete(operationId);
            activeEffectIds.delete(operationId);
        }
    };

    const handleUserInput = async (event: IAiDrivenTaskEvent) => {
        if (activeEffectIds.has(event.eventId)) return;
        activeEffectIds.add(event.eventId);
        const controller = new AbortController();
        activeEffectControllers.set(event.eventId, {controller, projectId: event.projectId, threadId: event.threadId,
            turnId: event.turnId, runId: event.runId});
        try {
            const result = await runUserInputTool('用户补充输入', event.payload, terminal, globalModal, controller.signal);
            if (controller.signal.aborted || !accepting) return;
            await steerAiDrivenTask({
                threadId: event.threadId, expectedTurnId: event.turnId, runId: event.runId,
                projectId: event.projectId, inputId: 'web-user-input-' + event.eventId, input: JSON.stringify(result),
            }, {suppressErrorMessage: true});
        } catch (error) {
            const serialized = serializeFrontendEffectError(error);
            const code = text(serialized.code);
            if (controller.signal.aborted || code === 'effect_cancelled') return;
            const inputId = `web-user-input-${event.eventId}`;
            const status = code === 'user_cancelled' ? 'cancelled' : 'failed';
            const questions = Array.isArray(event.payload.questions) ? event.payload.questions : [];
            const questionIds = questions.flatMap(item => {
                const question = asRecord(item);
                return text(question?.id) ? [text(question?.id)] : [];
            });
            const input = {
                interaction: 'userInput', status, ...serialized, inputId, eventId: event.eventId, questionIds,
                interactionState: {status, answers: 'absent'},
                actualValue: serialized.actualValue ?? {status, answers: 'absent'}, actualType: serialized.actualType ?? 'object',
                expectedValue: serialized.expectedValue ?? {status: 'submitted', answers: Object.fromEntries(questionIds.map(id => [id, {answers: ['非空字符串']}]))},
                recovery: '不要自动重复提问；等待用户追加要求，或继续可独立执行的工作。',
            };
            try {
                await steerAiDrivenTask({threadId: event.threadId, expectedTurnId: event.turnId, runId: event.runId,
                    projectId: event.projectId, inputId, input: JSON.stringify(input)}, {suppressErrorMessage: true});
            } catch (steerError) {
                aiDrivenDevWarn('user input bridge failed:', steerError);
            }
        } finally {
            activeEffectControllers.delete(event.eventId);
            activeEffectIds.delete(event.eventId);
        }
    };

    const cleanupTurn = (event: IAiDrivenTaskEvent) => {
        const key = turnKey(event);
        const resources = turns.get(key);
        if (!resources || resources.runId !== event.runId) return;
        resources?.controller.abort();
        if (resources?.session?.isActive()) resources.session.clearDraft(key);
        if (!resources.shared) resources.session?.dispose();
        turns.delete(key);
        effectQueues.delete(key);
    };

    const handleEvent = async (event: IAiDrivenTaskEvent) => {
        if (!accepting) return;
        const task = (async () => {
            const isTurnEnd = ['turn.cancelled', 'turn.failed', 'turn.completed', 'turn.interrupted', 'turn.budgetExhausted'].includes(event.kind);
            if (isTurnEnd) {
                endedRuns.add(runKey(event));
                abortTurnEffects(event);
                cleanupTurn(event);
                return;
            }
            const requested = event.kind === 'agent.canvas_operation.prepared' || event.kind === 'agent.frontend_tool.prepared';
            // Capture the registration before queueing. A replacement cannot inherit a pending call.
            const tool = requested ? tools.get(text(event.payload.operationType)) : undefined;
            const action = requested ? () => handleTool(event, tool)
                : event.kind === 'turn.waiting' && event.payload.status === 'waitingUserInput' ? () => handleUserInput(event) : null;
            if (!action || endedRuns.has(runKey(event))) return;
            const key = turnKey(event);
            const queue = effectQueues.get(key) ?? {exclusive: Promise.resolve(), reads: new Set<Promise<void>>(), pending: 0};
            effectQueues.set(key, queue);
            const isRead = tool?.permission === 'read' && !tool.exclusive;
            const predecessors = isRead ? [queue.exclusive] : [queue.exclusive, ...queue.reads];
            const queued = Promise.all(predecessors.map(predecessor => predecessor.catch(() => undefined))).then(async () => {
                if (accepting && !endedRuns.has(runKey(event))) await action();
            });
            if (isRead) queue.reads.add(queued); else queue.exclusive = queued;
            queue.pending += 1;
            try { await queued; }
            finally {
                queue.reads.delete(queued);
                if (--queue.pending === 0 && effectQueues.get(key) === queue) effectQueues.delete(key);
            }
        })();
        inflight.add(task);
        try { await task; }
        finally { inflight.delete(task); }
    };

    const abortTurnEffects = (event: IAiDrivenTaskEvent) => {
        abortMatchingEffects(event.projectId, event.threadId, event.turnId, event.runId);
    };

    const invalidateInactiveScopes = () => {
        const invalidTurnKeys = new Set<string>();
        const errors: unknown[] = [];
        for (const [key, resources] of [...turns]) {
            const scope = {projectId: resources.scope.rootId, workspace: resources.scope, sceneVersion: resources.sceneVersion};
            if (currentScopeMatches(scope)) continue;
            invalidTurnKeys.add(key);
            try { resources.session?.clearDraft(resources.ownerKey); }
            catch (error) { errors.push(error); }
            try { resources.controller.abort(); }
            catch (error) { errors.push(error); }
            try { if (!resources.shared) resources.session?.dispose(); }
            catch (error) { errors.push(error); }
            finally { turns.delete(key); }
        }
        for (const effect of activeEffectControllers.values()) {
            if (!invalidTurnKeys.has(JSON.stringify([effect.projectId, effect.threadId, effect.turnId]))) continue;
            try { effect.controller.abort(); }
            catch (error) { errors.push(error); }
        }
        if (errors.length) throw new AggregateError(errors, 'AI 工作空间切换清理失败。');
    };

    const pause = () => {
        accepting = false;
        stopping = true;
        stopGeneration += 1;
        for (const effect of activeEffectControllers.values()) effect.controller.abort();
    };
    const prepareStop = async () => {
        const generation = stopGeneration;
        const pending = Promise.allSettled([...inflight]);
        let timeout: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([pending, new Promise(resolve => { timeout = setTimeout(resolve, 8_000); })]);
        if (timeout !== undefined) clearTimeout(timeout);
        if (!stopping || generation !== stopGeneration) return;
    };
    const cancelStop = () => {
        accepting = true;
        if (!stopping) return;
        stopping = false;
        stopGeneration += 1;
        const errors: unknown[] = [];
        for (const [key, resources] of [...turns]) {
            const scope = {projectId: resources.scope.rootId, workspace: resources.scope, sceneVersion: resources.sceneVersion};
            if (!currentScopeMatches(scope)) {
                try { resources.session?.clearDraft(resources.ownerKey); }
                catch (error) { errors.push(error); }
                try { resources.controller.abort(); }
                catch (error) { errors.push(error); }
                try { if (!resources.shared) resources.session?.dispose(); }
                catch (error) { errors.push(error); }
                finally { turns.delete(key); }
            }
        }
        if (errors.length) throw new AggregateError(errors, '取消 AI 插件停止时清理旧工作空间失败。');
    };
    const withdraw = async () => {
        pause();
        const errors: unknown[] = [];
        for (const resources of turns.values()) {
            try { resources.session?.clearDraft(resources.ownerKey); }
            catch (error) { errors.push(error); }
            try { resources.controller.abort(); }
            catch (error) { errors.push(error); }
        }
        try { await prepareStop(); }
        catch (error) { errors.push(error); }
        for (const resources of turns.values()) {
            try { if (!resources.shared) resources.session?.dispose(); }
            catch (error) { errors.push(error); }
        }
        try { turns.clear(); }
        catch (error) { errors.push(error); }
        try { effectQueues.clear(); }
        catch (error) { errors.push(error); }
        try { activeEffectIds.clear(); }
        catch (error) { errors.push(error); }
        try { activeEffectControllers.clear(); }
        catch (error) { errors.push(error); }
        stopping = false;
        endedRuns.clear();
        if (errors.length) throw new AggregateError(errors, 'AI 草稿会话清理期间发生错误。');
    };
    const readDraftSession = (scope?: DesignerWorkspaceIdentity, sceneVersion?: number) => {
        for (const resources of turns.values())
            if (!resources.shared && resources.session?.isActive() && (!scope || sameWorkspace(resources.scope, scope))
                && (sceneVersion === undefined || resources.session.sceneVersion === sceneVersion)) return resources.session;
        return undefined;
    };
    return {handleEvent, pause, prepareStop, cancelStop, withdraw, readDraftSession, invalidateInactiveScopes};
}

function classifyEffectCompletion(mutatesCanvas: boolean, record: Record<string, unknown> | null): {status: 'applied' | 'rejected' | 'failed'; partial: boolean} {
    if (record?.confirmed === false) return {status: 'rejected', partial: false};
    if (!mutatesCanvas || !record || !Array.isArray(record.failed) || record.failed.length === 0)
        return {status: 'applied', partial: false};
    const hasApplied = (Array.isArray(record.applied) && record.applied.length > 0)
        || (Array.isArray(record.deletedComponentIds) && record.deletedComponentIds.length > 0)
        || (Array.isArray(record.partiallyApplied) && record.partiallyApplied.length > 0);
    return {status: 'failed', partial: hasApplied || record.partial === true};
}

function asRecord(value: unknown): Record<string, any> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, any> : null;
}
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
