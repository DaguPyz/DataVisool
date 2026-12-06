/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {notFoundPageKey} from '@datavisool/sdk/plugin/contracts/notFoundPage';
import {routerKey} from '@datavisool/sdk/plugin/contracts/router';

const NotFound = lazy(() => import('./NotFound.tsx'));

export function createNotFoundPlugin({homePath}: {homePath: string}): Plugin {
    return {
        id: 'not-found',
        name: '页面未找到',
        description: '在访问不存在的路由时显示页面未找到提示。',
        logo: {type: 'icon', name: 'IconXCircle'},
        category: 'system',
        version: '0.1.0',
        requires: [routerKey],
        provides: [notFoundPageKey],
        activate(context) {
            const router = context.get(routerKey);
            const render = () => <NotFound onHome={() => router.navigate(homePath)}/>;
            const routes = router.registerRoutes([
                {id: 'legacy:not-found', path: '/notFound', render},
                {id: 'legacy:fallback', path: '/*', render},
            ]);
            context.onStop(routes);
            context.onDispose(routes.dispose);
            context.provide(notFoundPageKey, {render});
        },
    };
}
