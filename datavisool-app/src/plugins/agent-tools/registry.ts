/* Licensed under the DataVisool License. */
import type {
    AgentFrontendTool, AgentToolDefinition, AgentToolHandle, AgentToolsService,
} from '@datavisool/sdk/plugin/contracts/agent';

function definition({name, description, executor, permission, parameters}: AgentFrontendTool): AgentToolDefinition {
    return {name, description, executor, permission, parameters: structuredClone(parameters)};
}

/** A handle belongs to one registration, even when a replacement uses the same name. */
export function createAgentTools() {
    const entries = new Map<string, {handle: AgentToolHandle; lifetime: AbortController}>();
    let active = true;

    const register = (tool: AgentFrontendTool) => {
        if (!active || typeof tool.name !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(tool.name) || entries.has(tool.name)
            || typeof tool.description !== 'string' || !tool.description.trim()
            || tool.executor !== 'frontend' || !['read', 'write', 'approval'].includes(tool.permission)
            || (tool.mutatesCanvas && tool.permission === 'read') || tool.parameters?.type !== 'object' || typeof tool.execute !== 'function')
            throw new Error('Agent 工具无效或重复注册 ' + tool.name);
        const lifetime = new AbortController();
        const execute = tool.execute.bind(tool);
        const presentation = Object.freeze({...tool.presentation, title: tool.presentation?.title || tool.name,
            detail: tool.presentation?.detail ?? tool.description});
        const handle: AgentToolHandle = {
            ...definition(tool), executor: 'frontend', presentation,
            serverDefined: tool.serverDefined, exclusive: tool.exclusive, mutatesCanvas: tool.mutatesCanvas,
            async execute(input, session, signal, call) {
                const pending = AbortSignal.any([signal, lifetime.signal]);
                const check = () => {
                    pending.throwIfAborted();
                    if (call && !call.isActive()) throw new Error('工具或工作空间已失效');
                };
                check();
                if (handle.permission !== 'read') {
                    if (!call || call.readOnly) throw new Error('只读任务禁止写入');
                    if (handle.permission === 'approval') {
                        const approved = await call.approve(presentation.title, pending);
                        check();
                        if (approved !== true) return {confirmed: false, code: 'user_rejected'};
                    }
                }
                const result = await execute(input, session, pending);
                // The caller validates the completed workspace and reports its original diagnostic.
                pending.throwIfAborted();
                return result;
            },
        };
        entries.set(handle.name, {handle: Object.freeze(handle), lifetime});
        return () => {
            if (entries.get(handle.name)?.handle !== handle) return;
            entries.delete(handle.name);
            lifetime.abort();
        };
    };
    const service: AgentToolsService = {
        register,
        registerAll(tools) {
            const releases: Array<() => void> = [];
            const release = () => { for (const remove of releases.splice(0).reverse()) remove(); };
            try {
                for (const tool of tools) releases.push(register(tool));
                return release;
            } catch (error) {
                release();
                throw error;
            }
        },
        get: name => entries.get(name)?.handle,
        list: () => Array.from(entries.values(), ({handle}) => definition(handle)),
        snapshot() {
            const tools = Array.from(entries.values(), ({handle}) => handle);
            return {
                frontendTools: tools.map(tool => tool.name),
                frontendDefinitions: tools.filter(tool => !tool.serverDefined).map(definition),
                toolPresentations: Object.fromEntries(tools.map(tool => [tool.name, tool.presentation])),
            };
        },
    };
    return {service, dispose() {
        active = false;
        for (const {lifetime} of entries.values()) lifetime.abort();
        entries.clear();
    }};
}
