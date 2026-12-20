/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {modelResourceFormat, modelResourcePagePath, type IThreeDModelResource} from '@/api/ModelResourceApi.ts';
import type {AgentFrontendTool} from '@datavisool/sdk/plugin/contracts/agent';
import type {BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {IPage} from '@datavisool/sdk/types';

export function createModelSearchTool(request: Pick<BackendRequestService, 'postOrThrow'>): AgentFrontendTool {
    return {
        name: 'search_3d_models',
        executor: 'frontend',
        permission: 'read',
        presentation: {title: '查找 3D 模型', detail: '按名称查询当前账号的模型资源', subject: '3D 模型资源'},
        description: '按名称查询当前账号的 3D 模型资源，每页 10 条。返回匹配模型的名称、入口地址 url 和格式 format。找不到或无法唯一确定时请用户指定，禁止编造地址。',
        parameters: {
            type: 'object',
            properties: {
                query: {type: 'string', description: '模型名称关键词，省略时列出全部模型'},
                page: {type: 'integer', minimum: 1, description: '从 1 开始，hasMore 为 true 时可查询下一页'},
            },
            additionalProperties: false,
        },
        async execute({query, page = 1}, _session, signal) {
            const result = await request.postOrThrow<IPage<IThreeDModelResource>>(modelResourcePagePath, {
                current: page, size: 10, searchValue: typeof query === 'string' ? query.trim() || null : null,
            }, {signal});
            const {current, size, total, records} = result;
            const models = records.flatMap(resource => {
                const format = modelResourceFormat(resource);
                if (!resource.url || !format) return [];
                return [{name: resource.name, url: resource.url, format}];
            });
            return {models, page: current, total, hasMore: current * size < total};
        },
    };
}
