/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/projectLoading';
import type {} from '@datavisool/sdk/plugin/contracts/screenFit';

export function createReleaseAccessPlugin(): Plugin {
    return {
        id: 'release-access',
        version: '0.1.0',
        requires: ['backendRequest', 'releaseProjectLoader', 'globalMessage', 'globalModal', 'router', 'screenFit'],
        provides: [],
        activate(context) {
            const {releaseProjectLoader, globalModal, router} = context;
            const {ScreenFit} = context.screenFit;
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
