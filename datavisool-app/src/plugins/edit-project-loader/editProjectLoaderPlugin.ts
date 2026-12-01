/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/projectLoading';
import type {} from '@datavisool/sdk/plugin/contracts/designerSession';
import {DesignerMode} from '@datavisool/sdk/types';

export function createEditProjectLoaderPlugin(): Plugin {
    return {
        id: 'edit-project-loader',
        version: '0.1.0',
        requires: ['projectLoading', 'backendRequest', 'designerSession'],
        provides: ['editProjectLoader'],
        activate(context) {
            const {backendRequest, designerSession, projectLoading} = context;
            const registration = projectLoading.registerProjectLoader({
                mode: DesignerMode.EDIT,
                componentData: 'saved',
                async open(id, {signal}) {
                    const {openSavedProject} = await import('@/api/engineering/openSavedProject.ts');
                    return openSavedProject(backendRequest, id, signal);
                },
            }, {prepare: designerSession.prepareProject});
            context.onDispose(registration.dispose);
            context.provide('editProjectLoader', {prepare: registration.prepare});
        },
    };
}
