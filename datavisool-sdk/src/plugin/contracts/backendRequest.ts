/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createEventKey, createServiceKey, type ServiceType} from '../../plugin.js';

export interface BackendResponse<T = unknown> {
    readonly code: number;
    readonly msg: string;
    readonly data?: T;
}

export interface BackendRequestOptions {
    readonly auth?: 'session' | 'anonymous';
    readonly headers?: HeadersInit;
    readonly signal?: AbortSignal | null;
    readonly loadingText?: string;
    readonly suppressErrorMessage?: boolean | ((response: BackendResponse) => boolean);
    readonly onSuccess?: (response: BackendResponse) => void;
    /** For requests such as an explicit logout that handle the expiry code themselves. */
    readonly handleSessionExpiry?: boolean;
}

export interface BackendUploadOptions extends BackendRequestOptions {
    readonly onProgress?: (percent: number) => void;
}

export class BackendRequestError extends Error {
    constructor(public readonly code: number, message: string) {
        super(message);
        this.name = 'BackendRequestError';
    }
}

/** Requests to the application's same-origin /api/ endpoints. */
export interface BackendRequestService {
    get<T>(path: string, options?: BackendRequestOptions): Promise<T | null>;
    post<T>(path: string, data: unknown, options?: BackendRequestOptions): Promise<T | null>;
    getOrThrow<T>(path: string, options?: BackendRequestOptions): Promise<T>;
    postOrThrow<T>(path: string, data: unknown, options?: BackendRequestOptions): Promise<T>;
    upload<T>(path: string, data: FormData | Readonly<Record<string, unknown>>, options?: BackendUploadOptions): Promise<T | null>;
}

export const backendRequestKey = createServiceKey<BackendRequestService>('backendRequest');

/** A request that failed in transit. HTTP responses and intentional cancellation do not emit it. */
export const backendTransportFailedKey = createEventKey<{
    readonly method: 'GET' | 'POST';
    readonly path: string;
}>('app/backend-request/transport-failed');

declare module '../../plugin.js' {
    interface PluginServices {
        backendRequest: ServiceType<typeof backendRequestKey>;
    }
}
