/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {Plugin} from '@datavisool/sdk/plugin';
import {projectLoadingKey, releaseProjectLoaderKey} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {DesignerMode} from '@datavisool/sdk/types';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';

export function createReleaseProjectLoaderPlugin(): Plugin {
    return {
        id: 'release-project-loader',
        name: '发布项目加载',
        description: '为发布访问页加载已发布的项目内容。',
        logo: {type: 'icon', name: 'IconGlobe'},
        category: 'service',
        version: '0.1.0',
        requires: [projectLoadingKey, backendRequestKey],
        provides: [releaseProjectLoaderKey],
        activate(context) {
            const backendRequest = context.get(backendRequestKey);
            const projectLoading = context.get(projectLoadingKey);
            const registration = projectLoading.registerProjectLoader({
                mode: DesignerMode.RELEASE,
                componentData: 'live',
                async open(id, options) {
                    const {openReleasedProject} = await import('./openReleasedProject.ts');
                    return openReleasedProject(backendRequest, id, options);
                },
            });
            context.onDispose(registration.dispose);
            context.provide(releaseProjectLoaderKey, {prepare: registration.prepare});
        },
    };
}
