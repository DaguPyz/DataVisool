/* Licensed under the DataVisool License. */
import type {EditorAiEditingSession} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import type {GlobalModalService} from '@datavisool/sdk/plugin/contracts/globalModal';
import {FrontendEffectClientError} from '@/shared/agent/FrontendEffectClientError.ts';
import {createCanvasOperationJournal} from './CanvasOperationJournal.ts';
import type {CanvasToolContext} from './canvasTools.ts';
import {runGetCurrentCanvasSelectionTool} from '../agentSelection.ts';
import {runApplyComponentPatchTool} from './tools/ApplyComponentPatchTool.ts';
import {runGetComponentSnapshotsTool} from './tools/GetComponentSnapshotsTool.ts';
import {runGetCurrentCanvasRevisionTool, runGetProjectSnapshotTool} from './tools/CanvasContextTools.ts';
import {runConfirmCanvasPatchTool} from './tools/ConfirmCanvasPatchTool.ts';
import {runDeleteCanvasComponentsTool} from './tools/DeleteCanvasComponentsTool.ts';
import {runRequestComponentSelectionTool, runShowPreviewTool} from './tools/PreviewInteractionTools.ts';
import {acceptRenderedDraftAfterUserConfirmation, runRenderDraftTool} from './tools/RenderDraftTool.ts';

type CanvasAction = (request: Readonly<Record<string, unknown>>, context: CanvasToolContext, signal: AbortSignal) => unknown;

export function createCanvasActions(globalModal: GlobalModalService) {
    const journal = createCanvasOperationJournal();
    const stage = (session: EditorAiEditingSession, signal: AbortSignal, draftId: string, revision?: number) => {
        if (signal.aborted || !session.isActive()) throw new Error('草稿任务已停止');
        const result = session.acceptDraft(draftId, revision);
        if (!result) throw new Error('无法合并草稿，请重新读取画布版本');
        return {status: 'draft-staged', reviewOnly: true, draftId, revision, layerCount: result.appliedLayerIds.length,
            componentBindings: result.componentBindings, resultRevision: String(session.readReview()!.revision)};
    };

    const discardDraft = ({session, ownerKey}: CanvasToolContext) =>
        runRenderDraftTool({action: 'clear', ownerKey}, session, journal);

    const previewDraft = async (raw: unknown, {session, ownerKey, terminal}: CanvasToolContext, signal: AbortSignal) => {
        const request = asRecord(raw) ?? {};
        const ready = asRecord(await runRenderDraftTool({...request, action: 'preview', ownerKey}, session, journal));
        if (ready?.status !== 'draft-preview-ready') return ready;
        const draftId = text(ready.draftId);
        const revision = typeof ready.revision === 'number' ? ready.revision : Number.NaN;
        if (!draftId || revision !== request.expectedDraftRevision)
            throw new FrontendEffectClientError('draft_revision_conflict', '分区草稿版本与请求不一致，请重新预览', {
                fieldPath: 'expectedDraftRevision', actualValue: revision, expectedValue: request.expectedDraftRevision,
            });
        if (session.readReview?.()) return stage(session, signal, draftId, revision);
        try {
            const preview = await runShowPreviewTool({draftId, message: text(request.message) || '请检查完整页面预览。确认后将统一写入正式画布。'}, session, terminal, globalModal, signal);
            if (!preview.confirmed) {
                if (!signal.aborted) session.clearDraft(ownerKey);
                return {status: 'draft-rejected', confirmed: false, draftId, layerCount: 0};
            }
            if (signal.aborted || !session.isActive())
                throw new FrontendEffectClientError('effect_cancelled', '等待预览确认期间任务已停止');
            const currentDraft = session.readDraft();
            if (!currentDraft || currentDraft.draftId !== draftId || currentDraft.revision !== revision)
                throw new FrontendEffectClientError('draft_revision_conflict', '确认前分区草稿已变化，请重新预览', {
                    fieldPath: 'draft.revision', actualValue: currentDraft?.revision ?? null, expectedValue: revision,
                });
            return {...acceptRenderedDraftAfterUserConfirmation(draftId, revision, session), confirmed: true};
        } catch (error) {
            if (!signal.aborted && session.isActive()) session.clearDraft(ownerKey);
            throw error;
        }
    };

    const executeCreateOrRender = async (raw: unknown, {session, ownerKey, terminal}: CanvasToolContext, signal: AbortSignal, draft: boolean) => {
        const request = asRecord(raw) ?? {};
        const isPartitionRender = draft
            && (request.layout != null || request.regionId != null || request.draftId != null);
        const rendered = asRecord(await runRenderDraftTool({...request, action: draft ? text(request.action) || 'render' : 'render', ownerKey}, session, journal));
        if (!isPartitionRender && session.readReview?.() && rendered?.status === 'draft-rendered')
            return stage(session, signal, text(rendered.draftId), Number(rendered.revision));
        if (isPartitionRender || request.interactive === false)
            return rendered;
        const draftId = text(rendered?.draftId);
        const revision = typeof rendered?.revision === 'number' ? rendered.revision : undefined;
        if (rendered?.status !== 'draft-rendered' || !draftId) return rendered;
        try {
            const preview = await runShowPreviewTool({
                draftId,
                message: text(request.message) || '请检查画布上的临时页面预览。确认后将写入正式画布。',
            }, session, terminal, globalModal, signal);
            if (!preview.confirmed) {
                if (!signal.aborted) session.clearDraft(ownerKey);
                return {status: 'draft-rejected', confirmed: false, draftId, layerCount: 0};
            }
            if (signal.aborted || !session.isActive())
                throw new FrontendEffectClientError('effect_cancelled', '等待预览确认期间任务已停止');
            return {...acceptRenderedDraftAfterUserConfirmation(draftId, revision, session), confirmed: true};
        } catch (error) {
            if (!signal.aborted && session.isActive()) session.clearDraft(ownerKey);
            throw error;
        }
    };

    // Patch and delete have their own journal. Draft actions share one receipt across preview and merging.
    const draft = (run: CanvasAction, journalsAccept = false): CanvasAction => (request, context, signal) => {
        const hasId = Boolean(text(request.operationId));
        if (hasId !== Boolean(text(request.operationFingerprint)))
            throw new FrontendEffectClientError('invalid_operation_identity', '画布草稿动作必须同时携带 operationId 和 operationFingerprint', {
                fieldPath: hasId ? 'operationFingerprint' : 'operationId',
                actualValue: hasId ? request.operationFingerprint : request.operationId, expectedValue: 'non-empty string',
            });
        // Legacy render requests record acceptance inside the renderer.
        if (journalsAccept && request.action === 'accept') return run(request, context, signal);
        return journal.run(request, () => run(request, context, signal));
    };
    const render = draft((request, context, signal) => {
        // 已入库的旧版待执行事件仍使用 action。
        if (request.action === 'preview') return previewDraft(request, context, signal);
        if (request.action === 'clear') return discardDraft(context);
        return executeCreateOrRender(request, context, signal, true);
    }, true);
    return {
        inspectPage: (request, {session}) => runGetComponentSnapshotsTool({...request, allPage: true}, session),
        snapshots: (request, {session}) => runGetComponentSnapshotsTool(request, session),
        project: (_, {session}) => runGetProjectSnapshotTool(session, runGetCurrentCanvasSelectionTool(session)),
        revision: (_, {session}) => runGetCurrentCanvasRevisionTool(session),
        create: draft((request, context, signal) => executeCreateOrRender(request, context, signal, false)),
        patch: (request, {session}) => runApplyComponentPatchTool(request, session, journal),
        remove: (request, {session}) => runDeleteCanvasComponentsTool(request, session, journal),
        render,
        preview: draft(previewDraft),
        discard: draft((_, context) => discardDraft(context)),
        confirm: (request, _, signal) => runConfirmCanvasPatchTool(request, globalModal, signal),
        select: (request, {terminal}, signal) => runRequestComponentSelectionTool(request, terminal, globalModal, signal),
    } satisfies Record<string, CanvasAction>;
}

function asRecord(value: unknown): Record<string, any> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, any> : null;
}
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
