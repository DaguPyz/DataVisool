/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type {BackendRequestOptions, BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';

export interface IRole {
    id: string;
    name: string;
    description: string;
}

export const quickSearchRole = async (request: Pick<BackendRequestService, 'get'>, keywords: string = '', options?: BackendRequestOptions) => {
    return await request.get<IRole[]>(`/api/role/quickSearch?${new URLSearchParams({keywords})}`, options);
}


export const getRoles = async (request: Pick<BackendRequestService, 'post'>, ids: string[], options?: BackendRequestOptions) => {
    return await request.post<IRole[]>(`/api/role/listByIds`, ids, options);
}

