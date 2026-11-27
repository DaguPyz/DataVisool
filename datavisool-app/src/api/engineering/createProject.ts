/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {IProjectInfoManager} from '@datavisool/sdk/types';
import type {BackendRequestOptions, BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';

export function createProject(request: Pick<BackendRequestService, 'post'>, project: IProjectInfoManager, options?: BackendRequestOptions): Promise<string | null> {
    return request.post<string>('/api/project/create', project, options);
}
