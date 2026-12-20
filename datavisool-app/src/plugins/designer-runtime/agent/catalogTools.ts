/* Licensed under the DataVisool License. */
import type {AgentFrontendTool} from '@datavisool/sdk/plugin/contracts/agent';
import type {BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {DesignerCatalog} from '@datavisool/sdk/plugin/contracts/designerCatalog';

/** The server owns the schemas of the existing document APIs. Load implementations on first use. */
export function catalogTools(prepare: () => Promise<DesignerCatalog>, backend: BackendRequestService): AgentFrontendTool[] {
    const read = (name: string, title: string, detail: string, subject: string, execute: AgentFrontendTool['execute']): AgentFrontendTool => ({
        name, description: detail, presentation: {title, detail, subject}, executor: 'frontend', permission: 'read',
        serverDefined: true, parameters: {type: 'object'}, execute,
    });
    return [
        read('get_component_catalog', '读取组件目录', '确认可用组件与类型信息', '组件目录',
            async () => (await import('./GetComponentCatalogTool.ts')).runGetComponentCatalogTool(await prepare())),
        read('get_component_data_contract', '读取数据说明书', '确认数据源结构与组件数据格式', '组件数据契约',
            async (input, session) => (await import('./GetComponentDataContractTool.ts')).runGetComponentDataContractTool(input, session, await prepare())),
        read('get_component_document', '读取组件说明', '确认组件能力和配置方式', '组件说明',
            async (input, _, signal) => (await import('./ComponentDocumentationTools.ts')).runGetComponentDocumentTool(input, await prepare(), backend, signal)),
        read('resolve_component_specs', '读取组件规格', '确认可配置的字段和取值范围', '组件规格',
            async (input, _, signal) => (await import('./ComponentDocumentationTools.ts')).runResolveComponentSpecsTool(input, await prepare(), backend, signal)),
        read('search_component_documents', '搜索组件说明', '查找组件能力与配置规则', '组件说明',
            async (input, _, signal) => (await import('./ComponentDocumentationTools.ts')).runSearchComponentDocumentsTool(input, await prepare(), backend, signal)),
        read('search_available_components', '查找可用组件', '匹配当前需求所需组件', '可用组件',
            async input => (await import('./ComponentDocumentationTools.ts')).runSearchAvailableComponentsTool(input, await prepare())),
    ];
}
