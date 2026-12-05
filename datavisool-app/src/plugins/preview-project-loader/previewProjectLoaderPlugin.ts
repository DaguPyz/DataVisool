/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {Plugin} from '@datavisool/sdk/plugin';
import {previewProjectLoaderKey, projectLoadingKey} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {DesignerMode} from '@datavisool/sdk/types';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';

export function createPreviewProjectLoaderPlugin(): Plugin {
    return {
        id: 'preview-project-loader',
        name: '预览项目加载',
        category: 'service',
        version: '0.1.0',
        requires: [projectLoadingKey, backendRequestKey],
        provides: [previewProjectLoaderKey],
        activate(context) {
            const backendRequest = context.get(backendRequestKey);
            const projectLoading = context.get(projectLoadingKey);
            const registration = projectLoading.registerProjectLoader({
                mode: DesignerMode.PREVIEW,
                componentData: 'live',
                async open(id, {signal}) {
                    const {openSavedProject} = await import('@/api/engineering/openSavedProject.ts');
                    return openSavedProject(backendRequest, id, signal);
                },
            });
            context.onDispose(registration.dispose);
            context.provide(previewProjectLoaderKey, {prepare: registration.prepare});
        },
    };
}
