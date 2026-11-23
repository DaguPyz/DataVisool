/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {layoutResolvedKey} from '@datavisool/sdk/plugin/contracts/layout';
import {homeRouteId} from '@datavisool/sdk/plugin/contracts/router';
import type {WorkbenchRouteViewProps, RegionRegistration} from '@datavisool/sdk/plugin/contracts/workbenchLayout';
import type {Plugin} from '@datavisool/sdk/plugin';

interface WorkbenchRouteOptions {
    readonly homePath: string;
    readonly loginPath: string;
}

function WorkbenchContent({outlet}: WorkbenchRouteViewProps) {
    return <>{outlet}</>;
}

/**
 * 登记工作台父路由和默认跳转，把当前子页面和位置交给选中的工作台布局。
 * @pluginDocs
 */
export function createWorkbenchRoutePlugin({homePath, loginPath}: WorkbenchRouteOptions): Plugin {
    return {
        id: 'workbench-route',
        requires: ['layout', 'router'],
        provides: [],
        activate(context) {
            const {layout, router} = context;
            const routes = router.registerRoutes([
                {
                    id: homeRouteId,
                    path: '/home',
                    render: ({outlet, location}) => {
                        const {View} = layout.resolveLayout('workbench');
                        return <View outlet={outlet} location={location}/>;
                    },
                },
                {id: 'app:home-index', parentId: homeRouteId, index: true, redirectTo: homePath},
            ], [homePath, loginPath]);

            context.onStop(routes);
            context.onDispose(routes.dispose);

            let content: RegionRegistration | undefined;
            context.onDispose(context.on(layoutResolvedKey, ({sceneId}) => {
                if (sceneId === 'workbench') {
                    content = layout.resolveLayout('workbench').registerRegion('content', {
                        id: 'workbench-content', View: WorkbenchContent,
                    });
                }
            }));
            context.onDispose(() => content?.dispose());
        },
    };
}
