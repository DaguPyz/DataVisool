/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/notFoundPage';
import type {} from '@datavisool/sdk/plugin/contracts/router';

const NotFound = lazy(() => import('./NotFound.tsx'));

export function createNotFoundPlugin({homePath}: {homePath: string}): Plugin {
    return {
        id: 'not-found',
        version: '0.1.0',
        requires: ['router'],
        provides: ['notFoundPage'],
        activate(context) {
            const {router} = context;
            const render = () => <NotFound onHome={() => router.navigate(homePath)}/>;
            const routes = router.registerRoutes([
                {id: 'legacy:not-found', path: '/notFound', render},
                {id: 'legacy:fallback', path: '/*', render},
            ]);
            context.onStop(routes);
            context.onDispose(routes.dispose);
            context.provide('notFoundPage', {render});
        },
    };
}
