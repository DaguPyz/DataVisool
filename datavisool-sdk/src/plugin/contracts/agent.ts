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
export interface AgentFrontendTool extends AgentToolDefinition {
    readonly executor: 'frontend';
    execute(input: Readonly<Record<string, unknown>>, session: AgentToolSession, signal: AbortSignal): Promise<unknown> | unknown;
}
export const agentToolsKey = createServiceKey<{
    register(tool: AgentFrontendTool): () => void;
    list(): AgentToolDefinition[];
    get(name: string): AgentFrontendTool | undefined;
}>('agentTools');

declare module '../../plugin.js' {
    interface PluginServices {
        agentModels: ServiceType<typeof agentModelsKey>;
        agentTools: ServiceType<typeof agentToolsKey>;
    }
}
