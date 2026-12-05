/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {routerKey} from '@datavisool/sdk/plugin/contracts/router';

const NoAuth = lazy(() => import('./NoAuth.tsx'));

export function createAccessDeniedPlugin({homePath}: {homePath: string}): Plugin {
    return {
        id: 'access-denied',
        name: '访问受限页',
        category: 'system',
        version: '0.1.0',
        requires: [routerKey],
        provides: [],
        activate(context) {
            const router = context.get(routerKey);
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
