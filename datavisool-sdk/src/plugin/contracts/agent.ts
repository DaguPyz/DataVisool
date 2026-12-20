/* Licensed under the DataVisool License. */
import {createServiceKey, type ServiceType} from '../../plugin.js';
import type {EditorAiEditingSession} from './editorCanvas.js';

export interface AgentModel {
    modelId: string;
    displayName: string;
    enabled: boolean;
    contextWindow: number;
    maxTokens?: number;
    temperature?: number;
    streaming: boolean;
    tools: boolean;
    vision: boolean;
    reasoning: boolean;
    structured: boolean;
    passed?: boolean;
    elapsedMs?: number;
    error?: string;
}
export interface AgentConnection {
    id: string;
    name: string;
    provider: string;
    variants: AgentModel[];
    defaultVariant?: string;
}
export const agentModelsKey = createServiceKey<{list(): Promise<AgentConnection[]>}>('agentModels');

export interface AgentToolDefinition {
    readonly name: string;
    readonly description: string;
    readonly executor: 'frontend' | 'backend';
    readonly permission: 'read' | 'write' | 'approval';
    readonly parameters: Readonly<Record<string, unknown>>;
}
// Tools receive only scene reads. Applying, saving and undoing are reserved for the review UI.
export type AgentToolSession = Pick<EditorAiEditingSession,'readCanvas'|'readComponents'|'readSelection'> & {
    readReview(): Pick<NonNullable<ReturnType<EditorAiEditingSession['readReview']>>, 'revision'|'changes'|'conflicted'> | undefined;
};
/** Display data only. Never use a saved presentation to authorize execution. */
export interface AgentToolPresentation {
    readonly title: string;
    readonly detail: string;
    readonly subject?: string;
    readonly hidden?: boolean;
    readonly canvasOperation?: 'createComponents' | 'patchComponents' | 'draft';
}

export interface AgentToolCall {
    readonly readOnly: boolean;
    isActive(): boolean;
    approve(title: string, signal: AbortSignal): Promise<boolean>;
}
export interface AgentFrontendTool extends AgentToolDefinition {
    readonly executor: 'frontend';
    readonly presentation?: AgentToolPresentation;
    /** Existing Java tools already have a model schema. New plugin tools supply their own. */
    readonly serverDefined?: boolean;
    /** Interactive reads must wait for other calls to finish. */
    readonly exclusive?: boolean;
    /** Only these calls produce canvas receipts and draft revisions. */
    readonly mutatesCanvas?: boolean;
    execute(input: Readonly<Record<string, unknown>>, session: AgentToolSession, signal: AbortSignal): Promise<unknown> | unknown;
}
export interface AgentToolHandle extends AgentFrontendTool {
    readonly presentation: AgentToolPresentation;
    /** Without a task context only reads are allowed. Handles expire on withdrawal. */
    execute(input: Readonly<Record<string, unknown>>, session: AgentToolSession, signal: AbortSignal, call?: AgentToolCall): Promise<unknown>;
}
export interface AgentToolSnapshot {
    frontendTools: string[];
    frontendDefinitions: AgentToolDefinition[];
    toolPresentations: Record<string, AgentToolPresentation>;
}
export interface AgentToolsService {
    register(tool: AgentFrontendTool): () => void;
    registerAll(tools: readonly AgentFrontendTool[]): () => void;
    list(): AgentToolDefinition[];
    get(name: string): AgentToolHandle | undefined;
    snapshot(): AgentToolSnapshot;
}
export const agentToolsKey = createServiceKey<AgentToolsService>('agentTools');

declare module '../../plugin.js' {
    interface PluginServices {
        agentModels: ServiceType<typeof agentModelsKey>;
        agentTools: ServiceType<typeof agentToolsKey>;
    }
}
