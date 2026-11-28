/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {Base64Util} from '@datavisool/sdk';
import type {BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {DesignerProjectInput} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {BaseApi} from './BaseApi.ts';

/** Edit and preview read the same saved project through authenticated APIs. */
export function openSavedProject(request: BackendRequestService, id: string, signal: AbortSignal): DesignerProjectInput {
    return {
        readProject: () => new BaseApi(request).getProjectData(id, {signal}),
        dataAccess: {
            getCommonApi: commonApiId => request.get(`/api/commonApi/getCommonApi/${commonApiId}`),
            executeDatabase: ({targetDb, sql}) => request.post('/api/db/executor/execute', {
                id: targetDb, statement: Base64Util.toBase64(sql),
            }),
        },
    };
}
