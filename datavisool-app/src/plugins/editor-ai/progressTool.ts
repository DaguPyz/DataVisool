/* Licensed under the DataVisool License. */
import type {AgentFrontendTool} from '@datavisool/sdk/plugin/contracts/agent';
import type {AiDrivenProgressTerminalStore} from './AiDrivenProgressTerminalStore.ts';

/** Compatibility with existing tasks that send a progress update to the conversation. */
export function createProgressTool(terminal: AiDrivenProgressTerminalStore): AgentFrontendTool {
    return {
        name: 'push_ai_driven_progress_log', description: '同步当前执行进度',
        executor: 'frontend', permission: 'read', serverDefined: true, parameters: {type: 'object'},
        presentation: {title: '更新任务状态', detail: '同步当前执行进度'},
        async execute(input, _, signal) {
            const {runPushAiDrivenProgressLogTool} = await import('./frontend-effect/tools/PushAiDrivenProgressLogTool.ts');
            signal.throwIfAborted();
            return runPushAiDrivenProgressLogTool(input, terminal);
        },
    };
}
