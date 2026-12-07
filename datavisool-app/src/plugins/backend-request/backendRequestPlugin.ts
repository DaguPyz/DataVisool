/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import {
    backendRequestKey, backendTransportFailedKey, BackendRequestError, type BackendResponse, type BackendUploadOptions,
} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {routerKey} from '@datavisool/sdk/plugin/contracts/router';
import {sessionKey} from '@datavisool/sdk/plugin/contracts/session';
import axios, {type AxiosResponse} from 'axios';
import {createElement} from 'react';
import {LocalizedText} from '@datavisool/ui/basic';

function backendPath(path: string): string {
    if (!path.startsWith('/api/')) throw new TypeError('Backend requests require a relative /api/ path.');
    const base = 'http://localhost';
    const url = new URL(path, base);
    if (url.origin !== base || !url.pathname.startsWith('/api/'))
        throw new TypeError('Backend requests require a same-origin /api/ path.');
    return url.pathname + url.search;
}

async function readResponse<T>(response: AxiosResponse<Blob>): Promise<BackendResponse<T>> {
    const {status, statusText} = response;
    const contentType = String(response.headers['content-type'] ?? '').toLowerCase();
    let value: unknown = response.data;
    if (contentType.includes('/json') || contentType.includes('+json')) {
        const text = await response.data.text();
        try { value = JSON.parse(text); }
        catch { value = text; }
    } else if (contentType.startsWith('text/')) {
        value = await response.data.text();
    }
    const ok = status >= 200 && status < 300;
    if (value && typeof value === 'object' && 'code' in value && 'msg' in value) {
        const result = value as BackendResponse<T>;
        const code = Number(result.code);
        if (Number.isFinite(code)) return {...result, code: code === 200 && !ok ? status : code};
    }
    return ok ? {code: 200, msg: '', data: value as T} : {code: status, msg: statusText || '请求失败'};
}

export function createBackendRequestPlugin({loginPath}: {readonly loginPath: string}): Plugin {
    return {
        id: 'backend-request',
        name: '后端请求',
        description: '统一向后端发送请求，附带登录凭证并处理接口错误。',
        logo: {type: 'icon', name: 'IconSwap'},
        category: 'service',
        version: '0.1.0',
        requires: [globalMessageKey, routerKey, sessionKey],
        provides: [backendRequestKey],
        activate(context) {
            const globalMessage = context.get(globalMessageKey);
            const router = context.get(routerKey);
            const session = context.get(sessionKey);
            const requests = new Set<AbortController>();
            let active = true;

            function expireSession() {
                session.removeUser();
                if (!session.getUserInfo() && router.getLocation()?.pathname !== loginPath) {
                    void router.navigate(loginPath, {replace: true}).catch(error => {
                        console.error('登录过期后跳转失败。', error);
                    });
                }
            }

            async function request<T>(method: 'GET' | 'POST', path: string, data: unknown, options: BackendUploadOptions = {}, throws = false): Promise<T | null> {
                const cancel = () => {
                    if (throws) throw new DOMException('Backend request was aborted.', 'AbortError');
                    return null;
                };
                if (!active || options.signal?.aborted) return cancel();
                const url = backendPath(path);
                const authenticated = options.auth !== 'anonymous';
                const owner = authenticated ? session.getUserInfo() : null;
                const scopeChanged = () => {
                    if (!authenticated) return false;
                    const current = session.getUserInfo();
                    return current?.id !== owner?.id || current?.token !== owner?.token;
                };
                const headers = new Headers(options.headers);
                headers.delete('Authorization');
                if (owner?.token) headers.set('Authorization', `Bearer ${owner.token}`);
                if (data instanceof FormData) headers.delete('Content-Type');
                else if (method === 'POST' && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

                const controller = new AbortController();
                const abort = () => controller.abort();
                options.signal?.addEventListener('abort', abort, {once: true});
                requests.add(controller);
                let loading: string | undefined;
                try {
                    if (options.loadingText) loading = globalMessage.open({
                        type: 'loading', content: createElement(LocalizedText, {source: options.loadingText}), closable: false,
                    });
                    let result: BackendResponse<T>;
                    try {
                        const response = await axios<Blob>({
                            url, method, data,
                            headers: Object.fromEntries(headers),
                            signal: controller.signal,
                            responseType: 'blob',
                            validateStatus: () => true,
                            onUploadProgress: options.onProgress && (({loaded, total}) => {
                                if (total && !controller.signal.aborted && !scopeChanged()) options.onProgress!(loaded / total * 100);
                            }),
                        });
                        if (controller.signal.aborted) return cancel();
                        result = await readResponse<T>(response);
                    } catch (error) {
                        if (controller.signal.aborted || axios.isCancel(error) || scopeChanged()) return cancel();
                        const code = axios.isAxiosError(error) ? error.code : undefined;
                        if (code === axios.AxiosError.ERR_NETWORK || code === axios.AxiosError.ETIMEDOUT
                            || code === axios.AxiosError.ECONNABORTED) {
                            void context.emit(backendTransportFailedKey, {method, path: url}).catch(notificationError => {
                                console.error('通知后端连接失败时发生错误', notificationError);
                            });
                        }
                        result = {code: 500, msg: error instanceof Error ? error.message : '请求失败'};
                    }
                    if (controller.signal.aborted || scopeChanged()) return cancel();
                    if (result.code === 200) {
                        options.onSuccess?.(result);
                        return result.data as T;
                    }

                    const silent = typeof options.suppressErrorMessage === 'function'
                        ? options.suppressErrorMessage(result) : options.suppressErrorMessage;
                    if (!silent) void globalMessage.error(createElement(LocalizedText, {source: result.msg || '请求失败'}));
                    if (result.code === 10002 && owner?.token && options.handleSessionExpiry !== false && !scopeChanged()) expireSession();
                    if (throws) throw new BackendRequestError(result.code, result.msg || '请求失败');
                    return null;
                } finally {
                    if (loading) globalMessage.destroy(loading);
                    options.signal?.removeEventListener('abort', abort);
                    requests.delete(controller);
                }
            }

            context.provide(backendRequestKey, {
                get: (path, options) => request('GET', path, undefined, options),
                post: (path, data, options) => request('POST', path, data, options),
                async getOrThrow<T>(path: string, options?: BackendUploadOptions) {
                    return await request<T>('GET', path, undefined, options, true) as T;
                },
                async postOrThrow<T>(path: string, data: unknown, options?: BackendUploadOptions) {
                    return await request<T>('POST', path, data, options, true) as T;
                },
                upload: (path, data, options) => request('POST', path, data, options),
            });
            context.onDispose(() => {
                active = false;
                requests.forEach(controller => controller.abort());
                requests.clear();
            });
        },
    };
}
