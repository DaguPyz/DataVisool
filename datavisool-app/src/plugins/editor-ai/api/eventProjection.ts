/* Licensed under the DataVisool License. */
import {toolPresentation} from '../AiDrivenActivityPresentation.ts';

interface WebEvent {
    eventId: string;
    turnId: string | null;
    sequence: number;
    type: string;
    payload?: Record<string, unknown>;
}

/** Both live events and history use the same projection. Permission alone never implies a canvas edit. */
export function projectEvent(event: WebEvent) {
    let payload = event.payload ?? {};
    if (event.type.startsWith('tool.') || event.type.startsWith('frontend.effect.')) {
        const presentation = toolPresentation(payload);
        if (presentation) payload = {...payload, presentation};
    }
    const kind = normalizeEventKind(event.type, payload);
    return {kind, payload: normalizeEventPayload(kind, payload, event)};
}

export function canvasKind(payload: Record<string, unknown>) {
    const kind = toolPresentation(payload)?.canvasOperation;
    if (kind === 'createComponents' || kind === 'patchComponents') return kind;
    if (kind !== 'draft') return undefined;
    const request = asRecord(payload.request), result = asRecord(payload.result);
    if (request?.action === 'clear' || request?.interactive === false
        || result?.status === 'draft-rendered' || result?.status === 'draft-cleared') return undefined;
    return 'createComponents';
}

const normalizeEventKind = (type: string, payload: Record<string, unknown> = {}): string => {
    switch (type) {
        case "run.completed": return "turn.completed";
        case "run.failed": return "turn.failed";
        case "run.cancelled": return "turn.cancelled";
        case "run.interrupted": return "turn.interrupted";
        case "run.budget_exhausted": return "turn.budgetExhausted";
        case "input.required":
        case "approval.required": return "turn.waiting";
        case "frontend.effect.requested":
        case "frontend.effect.completed": {
            const group = canvasKind(payload) ? "agent.canvas_operation" : "agent.frontend_tool";
            const status = type === "frontend.effect.requested" ? "prepared"
                : payload.status === "applied" ? "applied" : payload.status === "rejected" ? "rejected" : "failed";
            return group + "." + status;
        }
        case "assistant.message.delta": return "item.delta";
        case "assistant.message.completed": return "item.completed";
        case "plan.updated": return "item.completed";
        case "tool.requested": return "item.started";
        case "tool.completed": return "item.completed";
        default: return type;
    }
};

const normalizeEventPayload = (
    kind: string,
    payload: Record<string, unknown>,
    event: WebEvent,
): Record<string, unknown> => {
    if (kind === "turn.waiting") {
        return {
            ...payload,
            status: event.type === "approval.required"
                ? (payload.status === "waitingUserConfirmation" ? "waitingUserConfirmation" : "waitingFrontendTool")
                : "waitingUserInput",
        };
    }
    if (kind === "item.delta") {
        return {
            itemId: typeof payload.itemId === "string" ? payload.itemId : event.turnId + ":assistant",
            itemType: "agentMessage",
            delta: typeof payload.text === "string" ? payload.text : "",
        };
    }
    if (event.type === "assistant.message.completed") {
        return {
            ...payload,
            item: {
                itemId: String(payload.itemId ?? (event.turnId + ":assistant:" + event.sequence)),
                itemType: "agentMessage",
                itemSequence: payload.itemSequence,
                status: "completed",
                payload: {text: typeof payload.text === "string" ? payload.text : ""},
            },
        };
    }
    if (event.type === "plan.updated") {
        return {
            ...payload,
            item: {
                itemId: String(payload.itemId ?? (event.turnId + ":plan:" + event.sequence)),
                itemType: "plan",
                status: "completed",
                payload,
            },
        };
    }
    if (kind === "item.started" || kind === "item.completed") {
        return {
            ...payload,
            item: {
                itemId: String(payload.requestId ?? (event.turnId + ":" + event.sequence)),
                itemType: "toolCall",
                status: toolItemStatus(kind, payload.status),
                payload: {...payload, toolName: typeof payload.name === "string" ? payload.name : "",
                    text: typeof payload.result === "string" ? payload.result : ""},
            },
        };
    }
    if (kind === "agent.canvas_operation.prepared") {
        const request = asRecord(payload.request);
        const scope = asRecord(request?.agentScope);
        const patches = Array.isArray(request?.patches) ? request.patches : [];
        const componentIds = Array.isArray(request?.componentIds)
            ? request.componentIds
            : patches.map((patch) => asRecord(patch)?.componentId).filter(Boolean);
        const operation = {
            ...(request ?? {}),
            operationId: payload.operationId,
            toolCallId: String(request?.toolCallId ?? payload.toolCallId ?? payload.operationId ?? event.eventId),
            projectId: payload.projectId ?? scope?.projectId ?? "",
            kind: canvasKind(payload),
            presentation: payload.presentation,
            componentIds,
            status: "prepared",
        };
        return {...payload, operation};
    }
    if (kind === "agent.canvas_operation.applied"
        || kind === "agent.canvas_operation.rejected"
        || kind === "agent.canvas_operation.failed") {
        const result = asRecord(payload.result);
        const operation = {
            operationId: payload.operationId,
            toolCallId: String(payload.toolCallId ?? payload.operationId ?? event.eventId),
            projectId: payload.projectId ?? "",
            kind: canvasKind(payload),
            presentation: payload.presentation,
            componentIds: Object.keys(asRecord(result?.componentBindings) ?? {}),
            status: kind === "agent.canvas_operation.applied"
                ? "applied"
                : kind === "agent.canvas_operation.rejected" ? "rejected" : "failed",
            error: kind === "agent.canvas_operation.failed" ? result : undefined,
        };
        return {...payload, operation};
    }
    return payload;
};

const toolItemStatus = (kind: string, status: unknown) => {
    if (kind === "item.started")
        return "inProgress";
    if (status === "failed" || status === "rejected")
        return "failed";
    if (status === "pending" || status === "waiting" || status === "deferred")
        return "waiting";
    return "completed";
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
    value !== null && typeof value === "object" && !Array.isArray(value)
        ? value as Record<string, unknown>
        : null;
