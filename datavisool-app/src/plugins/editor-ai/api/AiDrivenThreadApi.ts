/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type {BackendRequestOptions} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {getEditorAiRequest} from './backendRequest.ts';
import {projectEvent} from './eventProjection.ts';
import type {
    IAiDrivenThread,
    IAiDrivenThreadArchivePayload,
    IAiDrivenThreadCreatePayload,
    IAiDrivenThreadEventsPayload,
    IAiDrivenThreadEventsResult,
    IAiDrivenThreadListPayload,
    IAiDrivenThreadListResult,
    IAiDrivenThreadReadPayload,
    IAiDrivenThreadSummary,
    IAiDrivenThreadUpdatePayload,
    IAiDrivenThreadEvent,
} from "@/plugins/editor-ai/thread/AiDrivenThreadTypes.ts";

interface WebThreadResponse {
    threadId: string;
    projectId: string;
    title: string | null;
    status: string;
    currentTurnId: string | null;
    currentRunId?: string | null;
    currentTurnStatus?: string | null;
    createdAt?: number;
    updatedAt?: number;
}

interface WebEventResponse {
    eventId: string;
    threadId: string;
    turnId: string | null;
    runId: string | null;
    sequence: number;
    type: string;
    payload?: Record<string, unknown>;
    createdAt?: number;
    requestId?: string;
    schemaVersion?: string;
}

const toThread = (value: WebThreadResponse): IAiDrivenThread => {
    const archived = value.status === "archived";
    const updatedAt = value.updatedAt ?? value.createdAt ?? Date.now();
    return {
        threadId: value.threadId,
        projectId: value.projectId,
        title: value.title,
        titleSource: "auto",
        preview: null,
        status: archived ? "archived" : "active",
        createRequestId: value.threadId,
        rowVersion: 1,
        lastActivityAt: updatedAt,
        createdAt: value.createdAt ?? updatedAt,
        updatedAt,
        archivedAt: archived ? updatedAt : null,
    };
};

const toSummary = (value: WebThreadResponse): IAiDrivenThreadSummary => ({
    ...toThread(value),
    runtimeStatus: normalizeRuntimeStatus(value.currentTurnStatus),
    activeTurnId: value.currentTurnId,
    currentRunId: value.currentRunId ?? null,
});

const normalizeRuntimeStatus = (value?: string | null): IAiDrivenThreadSummary["runtimeStatus"] => {
    switch (value) {
        case "queued": return "created";
        case "running": return "running";
        case "verifying": return "verifying";
        case "waiting_input":
        case "waiting_user_input": return "waitingUserInput";
        case "waiting_frontend_tool": return "waitingFrontendTool";
        case "waiting_user_confirmation": return "waitingUserConfirmation";
        default: return "idle";
    }
};

const toEvent = (event: WebEventResponse): IAiDrivenThreadEvent => {
    const {kind, payload} = projectEvent(event);
    return {
        eventId: event.eventId,
        threadId: event.threadId,
        turnId: event.turnId ?? "",
        itemId: typeof payload.itemId === "string" ? payload.itemId : null,
        runId: event.runId ?? "",
        sequence: event.sequence,
        threadSequence: event.sequence,
        kind,
        payload,
        dedupeKey: event.eventId,
        schemaVersion: event.schemaVersion === "ai-driven-task/v3" ? 3 : 1,
        createdAt: event.createdAt ?? Date.now(),
    };
};

export const createAiDrivenThread = async (
    payload: IAiDrivenThreadCreatePayload,
    options?: BackendRequestOptions,
): Promise<IAiDrivenThread | null> => {
    const value = await getEditorAiRequest().post<WebThreadResponse>(
        "/api/aiDriven/thread/create",
        {
            threadId: payload.clientRequestId,
            projectId: payload.projectId,
            title: payload.title || "新建 AI 会话",
        },
        options,
    );
    return value ? toThread(value) : null;
};

export const listAiDrivenThreads = async (
    payload: IAiDrivenThreadListPayload,
    options?: BackendRequestOptions,
): Promise<IAiDrivenThreadListResult | null> => {
    const values = await getEditorAiRequest().post<WebThreadResponse[]>(
        "/api/aiDriven/thread/list",
        {projectId: payload.projectId},
        options,
    );
    if (!values)
        return null;
    const threads = values
        .filter((value) => (value.status === "archived") === payload.archived)
        .map(toSummary);
    return {data: threads, nextCursor: null};
};

export const readAiDrivenThread = async (
    payload: IAiDrivenThreadReadPayload,
    options?: BackendRequestOptions,
): Promise<IAiDrivenThreadSummary | null> => {
    const value = await getEditorAiRequest().post<WebThreadResponse>(
        "/api/aiDriven/thread/read",
        {projectId: payload.projectId, threadId: payload.threadId},
        options,
    );
    return value ? toSummary(value) : null;
};

export const updateAiDrivenThread = async (
    payload: IAiDrivenThreadUpdatePayload,
    options?: BackendRequestOptions,
): Promise<IAiDrivenThread | null> => {
    const value = await getEditorAiRequest().post<WebThreadResponse>(
        "/api/aiDriven/thread/update",
        {projectId: payload.projectId, threadId: payload.threadId, title: payload.title},
        options,
    );
    return value ? toThread(value) : null;
};

export const archiveAiDrivenThread = async (
    payload: IAiDrivenThreadArchivePayload,
    options?: BackendRequestOptions,
): Promise<IAiDrivenThread | null> => {
    const value = await getEditorAiRequest().post<WebThreadResponse>(
        payload.archived ? "/api/aiDriven/thread/archive" : "/api/aiDriven/thread/update",
        payload.archived
            ? {projectId: payload.projectId, threadId: payload.threadId}
            : {projectId: payload.projectId, threadId: payload.threadId, status: "active"},
        options,
    );
    return value ? toThread(value) : null;
};

export const getAiDrivenThreadEvents = async (
    payload: IAiDrivenThreadEventsPayload,
    options?: BackendRequestOptions,
): Promise<IAiDrivenThreadEventsResult | null> => {
    const values = await getEditorAiRequest().post<WebEventResponse[]>(
        "/api/aiDriven/thread/events",
        {
            projectId: payload.projectId,
            threadId: payload.threadId,
            cursor: payload.afterThreadSequence,
            limit: payload.limit,
        },
        options,
    );
    if (!values)
        return null;
    const data = values.map(toEvent);
    return {
        data,
        nextCursor: data.at(-1)?.threadSequence ?? payload.afterThreadSequence,
    };
};
