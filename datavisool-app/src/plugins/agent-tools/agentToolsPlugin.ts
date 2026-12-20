/* Licensed under the DataVisool License. */
import type {Plugin} from '@datavisool/sdk/plugin';
import {agentToolsKey} from '@datavisool/sdk/plugin/contracts/agent';
import {createAgentTools} from './registry.ts';

export function createAgentToolsPlugin(): Plugin {
    return {
        id: 'agent-tools',
        name: 'Agent 工具管理',
        description: '管理业务插件提供的 Agent 工具，校验权限并转发调用。',
        logo: {type: 'icon', name: 'IconBrain'},
        category: 'service',
        version: '0.1.0',
        requires: [],
        provides: [agentToolsKey],
        activate(context) {
            const {service, dispose} = createAgentTools();
            context.provide(agentToolsKey, service, {register: 'cleanup', registerAll: 'cleanup'});
            context.onDispose(dispose);
        },
    };
}
