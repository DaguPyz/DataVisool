/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {EditorProjectPublishRequest} from '@datavisool/sdk/plugin/contracts/editorProject';
import {BaseApi} from '@/api/engineering/BaseApi.ts';
import {HybridCryptoUtil} from '@/util/HybridCryptoUtil.ts';
import ProjectDataCodecUtil from '@/util/ProjectDataCodecUtil.ts';
import ProjectUtil, {type ProjectDependencyPayload} from '@/util/ProjectUtil.ts';

export async function publishProject(
    {snapshot, remoteComponentPaths, options, enqueue}: EditorProjectPublishRequest,
    backendRequest: BackendRequestService,
    signal: AbortSignal,
) {
    const {releaseType, encrypt, password, expirationDays} = options;
    if (encrypt && !password) throw new Error('开启加密时必须填写密码');
    const target = releaseType === 'OVERWRITE'
        ? await backendRequest.getOrThrow<{mainReleaseId?: string; contentRevision: number}>(
            '/api/release/target/' + snapshot.id, {signal})
        : undefined;
    const api = new BaseApi(backendRequest);
    const dependencies: ProjectDependencyPayload[] = [];
    await ProjectUtil.cyclicBuildReleaseDependencies(snapshot, dependencies, {
        signal, remoteComponentPaths, loadProjectData: id => api.getProjectData(id, {signal}),
    });
    if (signal.aborted) return;
    for (const dependency of dependencies) {
        dependency.projectJson = ProjectDataCodecUtil.compressIfBeneficial(dependency.projectJson);
    }
    const encryptedPassword = encrypt ? await HybridCryptoUtil.encryptRequest(password, backendRequest, signal) : null;
    const releaseId = await enqueue(async () => {
        if (signal.aborted) return;
        return (await backendRequest.post<string>('/api/release/release', {
            ...target, projectId: snapshot.id, releaseType, encrypt, password: encryptedPassword,
            expirationDate: expirationDays ?? null, dependencies,
        }, {signal})) ?? undefined;
    });
    if (!signal.aborted) return releaseId;
}
