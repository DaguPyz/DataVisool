/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {DesignerMode} from '@datavisool/sdk/types';

export function createPreviewProjectLoaderPlugin(): Plugin {
    return {
        id: 'preview-project-loader',
        version: '0.1.0',
        requires: ['projectLoading', 'backendRequest'],
        provides: ['previewProjectLoader'],
        activate(context) {
            const {backendRequest, projectLoading} = context;
            const registration = projectLoading.registerProjectLoader({
                mode: DesignerMode.PREVIEW,
                componentData: 'live',
                async open(id, {signal}) {
                    const {openSavedProject} = await import('@/api/engineering/openSavedProject.ts');
                    return openSavedProject(backendRequest, id, signal);
                },
            });
            context.onDispose(registration.dispose);
            context.provide('previewProjectLoader', {prepare: registration.prepare});
        },
    };
}
