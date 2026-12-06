/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {releaseProjectLoaderKey} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {screenFitKey} from '@datavisool/sdk/plugin/contracts/screenFit';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {globalModalKey} from '@datavisool/sdk/plugin/contracts/globalModal';
import {routerKey} from '@datavisool/sdk/plugin/contracts/router';

export function createReleaseAccessPlugin(): Plugin {
    return {
        id: 'release-access',
        name: '发布项目访问',
        description: '呈现已发布的项目，并按发布配置检查访问密码。',
        logo: {type: 'icon', name: 'IconLock'},
        category: 'editor',
        version: '0.1.0',
        requires: [backendRequestKey, releaseProjectLoaderKey, globalMessageKey, globalModalKey, routerKey, screenFitKey],
        provides: [],
        activate(context) {
            const releaseProjectLoader = context.get(releaseProjectLoaderKey);
            const globalModal = context.get(globalModalKey);
            const router = context.get(routerKey);
            const {ScreenFit} = context.get(screenFitKey);
            const Release = lazy(async () => {
                const [{default: Page}, createSession] = await Promise.all([
                    import('./DesignerReleasePage.tsx'),
                    releaseProjectLoader.prepare(),
                ]);
                return {default: () => <Page createSession={createSession} globalModal={globalModal} ScreenFit={ScreenFit}/>};
            });
            const routes = router.registerRoutes([
                {id: 'legacy:release', path: '/release/:id', render: () => <Release/>},
            ]);
            context.onStop(routes);
            context.onDispose(routes.dispose);
        },
    };
}
