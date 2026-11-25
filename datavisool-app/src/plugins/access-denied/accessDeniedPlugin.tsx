/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/router';

const NoAuth = lazy(() => import('./NoAuth.tsx'));

export function createAccessDeniedPlugin({homePath}: {homePath: string}): Plugin {
    return {
        id: 'access-denied',
        version: '0.1.0',
        requires: ['router'],
        provides: [],
        activate(context) {
            const {router} = context;
            const routes = router.registerRoutes([{
                id: 'legacy:no-auth',
                path: '/noAuth',
                render: () => <NoAuth onHome={() => router.navigate(homePath)}/>,
            }]);
            context.onStop(routes);
            context.onDispose(routes.dispose);
        },
    };
}
