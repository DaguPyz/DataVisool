/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {DesignerMode} from '@datavisool/sdk/types';

export function createEditProjectLoaderPlugin(): Plugin {
    return {
        id: 'edit-project-loader',
        version: '0.1.0',
        requires: ['projectLoading', 'backendRequest'],
        provides: ['editProjectLoader'],
        activate(context) {
            const {backendRequest, projectLoading} = context;
            const registration = projectLoading.registerProjectLoader({
                mode: DesignerMode.EDIT,
                componentData: 'saved',
                async open(id, {signal}) {
                    const {openSavedProject} = await import('@/api/engineering/openSavedProject.ts');
                    return openSavedProject(backendRequest, id, signal);
                },
            });
            context.onDispose(registration.dispose);
            context.provide('editProjectLoader', {prepare: registration.prepare});
        },
    };
}
