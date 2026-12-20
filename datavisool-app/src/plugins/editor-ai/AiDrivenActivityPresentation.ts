/* Licensed under the DataVisool License. */
import {agentToolsKey, type AgentToolPresentation} from '@datavisool/sdk/plugin/contracts/agent';
import {getContext} from '@/visloom/index.ts';

/** Prefer the label captured with the turn. Older turns can still use an installed tool's label. */
export function toolPresentation(payload: Record<string, unknown>): AgentToolPresentation | undefined {
    const saved = payload.presentation as AgentToolPresentation | undefined;
    if (typeof saved?.title === 'string' && saved.title) return saved;
    const name = payload.operationType ?? payload.toolName ?? payload.name;
    return typeof name === 'string' && name ? getContext().get(agentToolsKey).get(name)?.presentation : undefined;
}

export function getAiDrivenToolPresentation(payload: Record<string, unknown>): AgentToolPresentation {
    return toolPresentation(payload) ?? {title: '执行任务步骤', detail: 'Agent 正在处理当前任务'};
}

/** Replace whole identifiers only. Tool names never become regular expressions. */
export const humanizeAiDrivenToolNames = (text: string) =>
    text.replace(/[a-zA-Z0-9_-]+/g, name => getContext().get(agentToolsKey).get(name)?.presentation?.title ?? name);
