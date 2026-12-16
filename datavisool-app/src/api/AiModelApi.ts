/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type {IPage, IPageParam} from "@datavisool/sdk/types";
import type {BackendRequestOptions, BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';

import type {AgentModel} from '@datavisool/sdk/plugin/contracts/agent';

export interface IAiModel {
    variants?: AgentModel[];
    defaultVariant?: string;
    configRevision?: number;
    id?: string;
    key?: string;
    name?: string;
    provider?: string;
    providerLabel?: string;
    providerFamily?: string;
    baseUrl?: string;
    apiKey?: string;
    hasApiKey?: boolean;
    clearApiKey?: number;
    description?: string;
    temperature?: number;
    maxTokens?: number;
    enabled?: number;
    isDefault?: number;
    createTime?: string | number[];
    updateTime?: string | number[];
}

export interface IAiModelConfiguredListItem {
    /** 模型配置记录 id。 */
    id?: string;
    /** 用户在 AI 模型管理中维护的自定义模型名称。 */
    name?: string;
    /** 模型厂商标识。 */
    provider?: string;
}

export interface IAiDrivenProviderModel {
    /** 模型接口调用时使用的型号 id。 */
    modelName?: string;
    /** 前端展示用模型名称。 */
    label?: string;
    /** 是否为当前厂商下的默认型号。 */
    isDefault?: boolean;
    /** 该型号是否支持图片理解输入。 */
    supportsImageInput?: boolean;
    contextWindowTokens?: number;
    /** 留空配置时采用的输出预算；未指定则使用厂商 API 默认值。 */
    defaultMaxOutputTokens?: number | null;
    defaultMaxOutputTokensBasis?: "api-default" | "recommended-budget" | "model-output-limit" | null;
    defaultMaxOutputTokensSource?: string | null;
}

export interface IAiDrivenProviderModelsProvider {
    /** 模型厂商标识。 */
    provider?: string;
    /** 前端展示用模型厂商名称。 */
    providerLabel?: string;
    /** 厂商协议族，用于前端按协议区分调用适配。 */
    providerFamily?: string;
    /** 已知型号的参数建议，不代表当前连接的可用型号。 */
    models?: IAiDrivenProviderModel[];
}

export interface IAiModelPageParam extends Omit<IPageParam, "searchValue"> {
    searchValue?: string | null;
}

// 统一封装 AI 模型配置分页查询，避免界面层直接拼接接口地址和分页参数结构。
export const getAiModelPageList = async (
    request: Pick<BackendRequestService, 'post'>,
    pageParam: IAiModelPageParam,
    options?: BackendRequestOptions,
): Promise<IPage<IAiModel> | null> => request.post<IPage<IAiModel>>("/api/aiModel/pageList", pageParam, options);

/** 只提交连接 ID。仅使用型号接口返回的脱敏提示，不透传网络异常。 */
export const getAvailableModels = async (request: Pick<BackendRequestService, 'get'>, id: string, signal: AbortSignal) => {
    let error = '获取型号列表失败';
    const data = await request.get<string[]>('/api/aiModel/availableModels?id=' + encodeURIComponent(id), {
        signal, suppressErrorMessage: ({code, msg}) => {
            if (code === 502 && msg) error = msg.replace(/，可手动输入模型 ID$/, '');
            return true;
        },
    });
    return Array.isArray(data) && data.every(item => typeof item === 'string') ? {ids: data} : {ids: [], error};
};

/**
 * 轻量查询已配置 AI 模型列表，仅返回配置 id、自定义名称和厂商。
 */
export const getAiModelConfiguredList = async (request: Pick<BackendRequestService, 'get'>, options?: BackendRequestOptions): Promise<IAiModelConfiguredListItem[]> => {
    const data = await request.get<IAiModelConfiguredListItem[]>("/api/aiModel/configuredList", options);
    return data || [];
};

/**
 * 查询已知型号的默认参数和能力。
 */
export const getAiDrivenProviderModelProviders = async (request: Pick<BackendRequestService, 'get'>, options?: BackendRequestOptions): Promise<IAiDrivenProviderModelsProvider[]> => {
    const data = await request.get<IAiDrivenProviderModelsProvider[]>("/api/aiDriven/model/providers", options);
    return Array.isArray(data) ? data : [];
};
