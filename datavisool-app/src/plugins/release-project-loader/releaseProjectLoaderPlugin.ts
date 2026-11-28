/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {DesignerMode} from '@datavisool/sdk/types';

export function createReleaseProjectLoaderPlugin(): Plugin {
    return {
        id: 'release-project-loader',
        version: '0.1.0',
        requires: ['projectLoading', 'backendRequest'],
        provides: ['releaseProjectLoader'],
        activate(context) {
            const {backendRequest, projectLoading} = context;
            const registration = projectLoading.registerProjectLoader({
                mode: DesignerMode.RELEASE,
                componentData: 'live',
                async open(id, options) {
                    const {openReleasedProject} = await import('./openReleasedProject.ts');
                    return openReleasedProject(backendRequest, id, options);
                },
            });
            context.onDispose(registration.dispose);
            context.provide('releaseProjectLoader', {prepare: registration.prepare});
        },
    };
}
