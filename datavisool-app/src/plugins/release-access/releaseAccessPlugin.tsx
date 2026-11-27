/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {DesignerMode} from '@datavisool/sdk/types';

export function createReleaseAccessPlugin(): Plugin {
    return {
        id: 'release-access',
        version: '0.1.0',
        requires: ['backendRequest', 'designerRuntime', 'globalMessage', 'globalModal', 'router'],
        provides: [],
        activate(context) {
            const {designerRuntime, globalModal, router} = context;
            const Release = lazy(async () => {
                const [{default: Page}, createSession] = await Promise.all([
                    import('./DesignerReleasePage.tsx'),
                    designerRuntime.prepare(DesignerMode.RELEASE),
                ]);
                return {default: () => <Page createSession={createSession} globalModal={globalModal}/>};
            });
            const routes = router.registerRoutes([
                {id: 'legacy:release', path: '/release/:id', render: () => <Release/>},
            ]);
            context.onStop(routes);
            context.onDispose(routes.dispose);
        },
    };
}
