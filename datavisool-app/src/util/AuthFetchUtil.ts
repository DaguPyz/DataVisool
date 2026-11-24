/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import FetchUtil, {type FetchRequestInit} from "./FetchUtil.ts";
import AuthTools from "@/util/AuthTools.ts";
import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {getRequestMessages} from "@/api/requestMessages.ts";
import {createElement} from "react";
import {LocalizedText} from "@/i18n/LocalizedText.tsx";
import responseHandler from "@/api/ReponseHandler.ts";

export interface AuthRequestInit extends FetchRequestInit {
    /** A caller with a session capability supplies its token, including null for no session. */
    token?: string | null;
}

export class AuthRequestError extends Error {
    constructor(public readonly code: number, message: string) {
        super(message);
        this.name = "AuthRequestError";
    }
}

function showLoading(messages: GlobalMessageService | undefined, source: string | undefined): string | undefined {
    if (!source) return;
    return messages?.open({
        type: 'loading',
        content: createElement(LocalizedText, {source}),
        closable: false,
    });
}

/**
 * 带有权限验证的Fetch工具类
 */
export default class AuthFetchUtil {
    public static async post<T>(url: string, data: any, options?: AuthRequestInit): Promise<T> {
        const messages = getRequestMessages();
        const loadingKey = showLoading(messages, options?.loadingText);
        try {
            options = AuthFetchUtil.addToken(options);
            return await FetchUtil.post<T>(url, data, options);
        } finally {
            if (loadingKey) messages?.destroy(loadingKey);
        }
    }

    public static async postOrThrow<T>(url: string, data: any, options?: AuthRequestInit): Promise<T> {
        const messages = getRequestMessages();
        const loadingKey = showLoading(messages, options?.loadingText);
        try {
            const requestOptions = AuthFetchUtil.addToken(options);
            const response = await FetchUtil.doRequest(
                url,
                "POST",
                requestOptions.headers as Record<string, string>,
                data,
                requestOptions,
            );
            if (response.code !== 200) {
                responseHandler(response, options, messages);
                throw new AuthRequestError(response.code, response.msg || "请求失败");
            }
            return response.data as T;
        } finally {
            if (loadingKey) messages?.destroy(loadingKey);
        }
    }

    public static async get<T>(url: string, options?: AuthRequestInit): Promise<T> {
        const messages = getRequestMessages();
        const loadingKey = showLoading(messages, options?.loadingText);
        try {
            options = AuthFetchUtil.addToken(options);
            return await FetchUtil.get<T>(url, options);
        } finally {
            if (loadingKey) messages?.destroy(loadingKey);
        }
    }

    public static async getOrThrow<T>(url: string, options?: AuthRequestInit): Promise<T> {
        const messages = getRequestMessages();
        const loadingKey = showLoading(messages, options?.loadingText);
        try {
            const requestOptions = AuthFetchUtil.addToken(options);
            const response = await FetchUtil.doRequest(
                url, "GET", requestOptions.headers as Record<string, string>, {}, requestOptions,
            );
            if (response.code !== 200) {
                responseHandler(response, options, messages);
                throw new AuthRequestError(response.code, response.msg || "请求失败");
            }
            return responseHandler(response, options, messages) as T;
        } finally {
            if (loadingKey) messages?.destroy(loadingKey);
        }
    }

    private static addToken(options: AuthRequestInit = {}): AuthRequestInit {
        const token = options.token === undefined ? AuthTools.getToken() : options.token;
        options.headers = options.headers || {};
        (options.headers as any)['Authorization'] = `Bearer ${token}`;
        return options;
    }

}
