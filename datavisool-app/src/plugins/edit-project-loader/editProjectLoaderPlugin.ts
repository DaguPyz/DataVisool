/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {privateAssetAccessKey} from '@datavisool/sdk/plugin/contracts/privateAssetAccess';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editProjectLoaderKey, projectLoadingKey} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {designerSessionKey} from '@datavisool/sdk/plugin/contracts/designerSession';
import {DesignerMode} from '@datavisool/sdk/types';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';

export function createEditProjectLoaderPlugin(): Plugin {
    return {
        id: 'edit-project-loader',
        name: '编辑项目加载',
        description: '为编辑器加载可编辑的项目数据和资源。',
        logo: {type: 'icon', name: 'IconEditDocument'},
        category: 'service',
        version: '0.1.0',
        requires: [privateAssetAccessKey, projectLoadingKey, backendRequestKey, designerSessionKey],
        provides: [editProjectLoaderKey],
        activate(context) {
            const backendRequest = context.get(backendRequestKey);
            const designerSession = context.get(designerSessionKey);
            const projectLoading = context.get(projectLoadingKey);
            const registration = projectLoading.registerProjectLoader({
                mode: DesignerMode.EDIT,
                componentData: 'saved',
                async open(id, {signal}) {
                    await context.get(privateAssetAccessKey).prepare();
                    signal.throwIfAborted();
                    const {openSavedProject} = await import('@/api/engineering/openSavedProject.ts');
                    return openSavedProject(backendRequest, id, signal);
                },
            }, {prepare: designerSession.prepareProject});
            context.onDispose(registration.dispose);
            context.provide(editProjectLoaderKey, {prepare: registration.prepare});
        },
    };
}
