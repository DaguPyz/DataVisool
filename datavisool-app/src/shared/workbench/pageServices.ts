/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useSyncExternalStore} from 'react';
import type {PluginContext} from '@datavisool/sdk/plugin';
import {globalModalKey} from '@datavisool/sdk/plugin/contracts/globalModal';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {backendRequestKey, type BackendRequestOptions, type BackendUploadOptions} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {createI18nBinding} from '@datavisool/sdk/plugin/contracts/i18n';
import {privateAssetAccessKey} from '@datavisool/sdk/plugin/contracts/privateAssetAccess';
import {sessionKey} from '@datavisool/sdk/plugin/contracts/session';

export function createWorkbenchRequests(context: Pick<PluginContext, 'get' | 'onStop' | 'onDispose'>) {
    const backendRequest = context.get(backendRequestKey);
    const pending = new Set<Promise<unknown>>();
    let accepting = true;
    const canOperate = () => accepting;

    function trackWrite<T>(request: Promise<T>): Promise<T> {
        pending.add(request);
        return request.finally(() => { pending.delete(request); });
    }

    context.onStop({
        pause() { accepting = false; },
        async prepare() { await Promise.allSettled(pending); },
        cancel() { accepting = true; },
    });
    context.onDispose(() => { accepting = false; });

    return {
        canOperate,
        trackWrite,
        get<T>(url: string, options?: BackendRequestOptions): Promise<T | null> {
            if (!canOperate()) return Promise.resolve(null);
            const request = backendRequest.get<T>(url, options);
            return options?.signal ? request : trackWrite(request);
        },
        post<T>(url: string, data: unknown, options?: BackendRequestOptions): Promise<T | null> {
            if (!canOperate()) return Promise.resolve(null);
            const request = backendRequest.post<T>(url, data, options);
            return options?.signal ? request : trackWrite(request);
        },
        upload<T>(url: string, data: FormData | Readonly<Record<string, unknown>>, options?: BackendUploadOptions): Promise<T | null> {
            if (!canOperate()) return Promise.resolve(null);
            return trackWrite(backendRequest.upload<T>(url, data, options));
        },
    };
}

export type WorkbenchRequests = ReturnType<typeof createWorkbenchRequests>;

export function createWorkbenchPageServices(context: Pick<PluginContext, 'get' | 'on' | 'onStop' | 'onDispose'>) {
    return {
        ...createWorkbenchRequests(context),
        ...createI18nBinding(context),
        globalModal: context.get(globalModalKey),
        globalMessage: context.get(globalMessageKey),
        session: context.get(sessionKey),
    };
}

export type WorkbenchPageServices = ReturnType<typeof createWorkbenchPageServices>;

export function createResourcePageServices(context: Parameters<typeof createWorkbenchPageServices>[0]) {
    return {...createWorkbenchPageServices(context), assets: context.get(privateAssetAccessKey)};
}

export type ResourcePageServices = ReturnType<typeof createResourcePageServices>;

export function useWorkbenchLocale({i18n, subscribeLocale}: WorkbenchPageServices) {
    return useSyncExternalStore(subscribeLocale, i18n.getLocale);
}
