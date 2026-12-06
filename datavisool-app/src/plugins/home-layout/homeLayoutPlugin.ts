/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy} from 'react';
import {createWorkbenchRegionRegistry, workbenchLayoutInterfaceVersion} from '@datavisool/sdk/plugin/contracts/workbenchLayout';
import type {Plugin} from '@datavisool/sdk/plugin';
import {layoutKey} from '@datavisool/sdk/plugin/contracts/layout';

const classicWorkbenchLayoutId = 'workbench.classic';

/**
 * 登记工作台内置经典布局，负责侧栏区域、主内容和切页过场。
 * @pluginDocs
 */
export function createHomeLayoutPlugin(): Plugin {
    const HomeLayout = lazy(() => import('./HomeLayout.tsx'));
    return {
        id: 'home-layout',
        name: '工作台布局',
        description: '提供工作台页面的侧栏与内容区布局。',
        logo: {type: 'icon', name: 'IconPanels'},
        category: 'workbench',
        version: '0.1.0',
        requires: [layoutKey],
        provides: [],
        activate(context) {
            let accepting = true;
            const canNavigate = () => accepting;
            context.onStop({
                pause() { accepting = false; },
                cancel() { accepting = true; },
                prepare(scope) {
                    if (scope === 'plugin') throw new Error('The built-in workbench layout stops with the application.');
                },
            });
            const candidate = context.get(layoutKey).registerFallback({
                sceneId: 'workbench',
                layoutId: classicWorkbenchLayoutId,
                pluginId: 'home-layout',
                interfaceVersion: workbenchLayoutInterfaceVersion,
                priority: 0,
                create() {
                    const regions = createWorkbenchRegionRegistry();
                    return {
                        api: {
                            layoutId: classicWorkbenchLayoutId,
                            registerRegion: regions.registerRegion,
                            View: props => createElement(HomeLayout, {...props, regions, canNavigate}),
                        },
                        validateRegions: regions.validateRegions,
                    };
                },
            });
            context.onDispose(candidate.dispose);
        },
    };
}
