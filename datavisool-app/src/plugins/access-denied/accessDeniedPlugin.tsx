/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {routerKey} from '@datavisool/sdk/plugin/contracts/router';

const NoAuth = lazy(() => import('./NoAuth.tsx'));

export function createAccessDeniedPlugin({homePath}: {homePath: string}): Plugin {
    return {
        id: 'access-denied',
        name: '访问受限页',
        description: '在当前账号缺少访问权限时显示提示和返回工作台的入口。',
        logo: {type: 'icon', name: 'IconShield'},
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
