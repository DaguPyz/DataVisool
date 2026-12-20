/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type {BackendRequestOptions} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {getEditorAiRequest} from './backendRequest.ts';
import {projectEvent} from './eventProjection.ts';
import type {
    IAiDrivenTaskCancelPayload,
    IAiDrivenTaskCancelResult,
    IAiDrivenTaskEventsPayload,
    IAiDrivenTaskEventsResult,
    IAiDrivenTaskEvent,
    IAiDrivenTaskStatusPayload,
    IAiDrivenTaskSteerPayload,
    IAiDrivenTaskSteerResult,
    IAiDrivenTaskSubmitPayload,
    IAiDrivenTaskSubmitResult,
    IAiDrivenTaskResumePayload,
    IAiDrivenExecutionLimitsSnapshot,
    IAiDrivenTokenUsage,
    IAiDrivenCanvasOperationReceipt,
    AiDrivenTaskSubmitStatus,
} from "@/plugins/editor-ai/types/AiDrivenTaskSubmitTypes.ts";

interface WebTaskResponse {
    threadId: string;
    turnId: string;
    runId: string;
    turnStatus: string;
    runStatus: string;
    createdAt?: number;
    startedAt?: number;
    endedAt?: number;
    schemaVersion?: string;
    requestId?: string;
    projectId?: string;
    clientSessionId?: string;
    eventCursor?: number;
    limits?: IAiDrivenExecutionLimitsSnapshot;
    usage?: IAiDrivenTokenUsage;
    checkpointVersion?: number;
    recoverable?: boolean;
    operations?: IAiDrivenCanvasOperationReceipt[];
}

interface WebEventResponse {
    eventId: string;
    threadId: string;
    turnId: string;
    runId: string;
    sequence: number;
    type: string;
    payload?: Record<string, unknown>;
    createdAt?: number;
    requestId?: string;
    schemaVersion?: string;
}

const toTaskResult = (
    view: WebTaskResponse,
    scope: {projectId: string; requestId?: string; sessionId?: string},
): IAiDrivenTaskSubmitResult => {
    const status = normalizeTaskStatus(view.turnStatus || view.runStatus);
    return {
        taskId: view.turnId,
        runId: view.runId,
        threadId: view.threadId,
        turnId: view.turnId,
        eventCursor: view.eventCursor ?? 0,
        requestId: view.requestId ?? scope.requestId ?? "",
        projectId: view.projectId ?? scope.projectId,
        clientSessionId: view.clientSessionId ?? scope.sessionId ?? "",
        status,
        limits: view.limits,
        checkpointVersion: view.checkpointVersion,
        recoverable: view.recoverable,
        runtime: view.usage ? {usage: view.usage, operations: view.operations ?? []} : undefined,
        createdAt: view.createdAt ?? Date.now(),
        diagnostics: status === "failed"
            ? {
                error: {code: "agent_runtime_failed", message: "Agent 运行失败"},
                eventsRecorded: 0,
            }
            : undefined,
    };
};

const normalizeTaskStatus = (value: string): AiDrivenTaskSubmitStatus => {
    switch (value) {
        case "created": return "created";
        case "queued": return "queued";
        case "running": return "running";
        case "waiting_input":
        case "waiting_frontend_tool":
        case "waitingFrontendTool": return "waitingFrontendTool";
        case "waiting_user_input":
        case "waitingUserInput": return "waitingUserInput";
        case "waiting_user_confirmation":
        case "waitingUserConfirmation": return "waitingUserConfirmation";
        case "verifying": return "verifying";
        case "completed": return "completed";
        case "cancelled": return "cancelled";
        case "interrupted": return "interrupted";
        case "budget_exhausted":
        case "budgetExhausted": return "budgetExhausted";
        default: return "failed";
    }
};

const toTaskEvent = (event: WebEventResponse, projectId: string): IAiDrivenTaskEvent => {
    const {kind, payload} = projectEvent(event);
    return {
        eventId: event.eventId,
        threadId: event.threadId,
        turnId: event.turnId,
        itemId: typeof payload.itemId === "string" ? payload.itemId : null,
        runId: event.runId,
        requestId: event.requestId ?? "",
        projectId,
        sequence: event.sequence,
        threadSequence: event.sequence,
        kind,
        payload,
        dedupeKey: event.eventId,
        schemaVersion: event.schemaVersion === "ai-driven-task/v3" ? 3 : 1,
        createdAt: event.createdAt ?? Date.now(),
    };
};

export const submitAiDrivenTask = async (
    payload: IAiDrivenTaskSubmitPayload,
    options?: BackendRequestOptions,
): Promise<IAiDrivenTaskSubmitResult | null> => {
    const view = await getEditorAiRequest().post<WebTaskResponse>(
        "/api/aiDriven/task/submit",
        {
            schemaVersion: payload.schemaVersion,
            requestId: payload.requestId,
            sessionId: payload.sessionId,
            projectId: payload.projectId,
            threadId: payload.threadId,
            requirement: payload.requirement,
            model: payload.model,
            attachments: payload.attachments,
            inputText: payload.requirement,
            modelConfigId: payload.model.modelConfigId,
            runtimeModelId: payload.model.runtimeModelId,
            provider: payload.model.provider,
            context: {
                ...(payload.clientContext ?? {}),
                requestId: payload.requestId,
                sessionId: payload.sessionId,
                schemaVersion: payload.schemaVersion,
                shortcut: payload.shortcut,
                selection: payload.selection,
                canvasSnapshot: payload.canvasSnapshot,
                attachments: payload.attachments,
            },
        },
        options,
    );
    return view
        ? toTaskResult(view, {
            projectId: payload.projectId,
            requestId: payload.requestId,
            sessionId: payload.sessionId,
        })
        : null;
};

export const resumeAiDrivenTask = async (
    payload: IAiDrivenTaskResumePayload,
    options?: BackendRequestOptions,
): Promise<IAiDrivenTaskSubmitResult | null> => {
    const view = await getEditorAiRequest().postOrThrow<WebTaskResponse>("/api/aiDriven/task/resume", payload, options);
    return view ? toTaskResult(view, {projectId: payload.projectId, sessionId: payload.sessionId}) : null;
};

export const cancelAiDrivenTask = async (
    payload: IAiDrivenTaskCancelPayload,
    options?: BackendRequestOptions,
): Promise<IAiDrivenTaskCancelResult | null> => {
    const view = await getEditorAiRequest().post<WebTaskResponse>(
        "/api/aiDriven/task/cancel",
        {
            projectId: payload.projectId,
            threadId: payload.threadId,
            turnId: payload.turnId,
            runId: payload.runId,
        },
        options,
    );
    return view ? toTaskResult(view, {projectId: payload.projectId}) : null;
};

export const getAiDrivenTaskStatus = async (
    payload: IAiDrivenTaskStatusPayload,
    options?: BackendRequestOptions,
): Promise<IAiDrivenTaskSubmitResult | null> => {
    const view = await getEditorAiRequest().post<WebTaskResponse>(
        "/api/aiDriven/task/status",
        {
            projectId: payload.projectId,
            threadId: payload.threadId,
            turnId: payload.turnId,
            runId: payload.runId,
        },
        options,
    );
    return view ? toTaskResult(view, {projectId: payload.projectId}) : null;
};

export const steerAiDrivenTask = async (
    payload: IAiDrivenTaskSteerPayload,
    options?: BackendRequestOptions,
): Promise<IAiDrivenTaskSteerResult | null> => {
    const view = await getEditorAiRequest().post<WebTaskResponse>(
        "/api/aiDriven/task/steer",
        {
            projectId: payload.projectId,
            threadId: payload.threadId,
            turnId: payload.expectedTurnId,
            expectedTurnId: payload.expectedTurnId,
            runId: payload.runId,
            inputId: payload.inputId,
            input: payload.input,
            inputText: payload.input,
        },
        options,
    );
    return view
        ? {threadId: view.threadId, turnId: view.turnId, acceptedInputId: payload.inputId}
        : null;
};

export const getAiDrivenTaskEvents = async (
    payload: IAiDrivenTaskEventsPayload,
    options?: BackendRequestOptions,
): Promise<IAiDrivenTaskEventsResult | null> => {
    const events = await getEditorAiRequest().post<WebEventResponse[]>(
        "/api/aiDriven/task/events",
        {
            projectId: payload.projectId,
            threadId: payload.threadId,
            turnId: payload.turnId,
            runId: payload.runId,
            cursor: payload.afterSequence,
            limit: payload.limit,
        },
        options,
    );
    if (!events)
        return null;
    const mapped = events.map((event) => toTaskEvent(event, payload.projectId));
    return {
        events: mapped,
        nextCursor: mapped.at(-1)?.sequence ?? payload.afterSequence,
    };
};

export const completeAiDrivenFrontendOperation = async (
    payload: {
        operationId: string;
        status: "applied" | "rejected" | "failed" | "cancelled" | "conflict";
        resultRevision?: number | string;
        result?: Record<string, unknown>;
        projectId?: string;
        threadId?: string;
        turnId?: string;
        runId?: string;
    },
    options?: BackendRequestOptions,
) => await getEditorAiRequest().post<unknown>(
    "/api/aiDriven/task/operation/complete",
    payload,
    options,
);
