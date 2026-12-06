/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {previewProjectLoaderKey} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {screenFitKey} from '@datavisool/sdk/plugin/contracts/screenFit';
import {routerKey} from '@datavisool/sdk/plugin/contracts/router';
import {sessionKey} from '@datavisool/sdk/plugin/contracts/session';

export function createProjectPreviewPlugin(): Plugin {
    return {
        id: 'project-preview',
        name: '项目预览',
        description: '把编辑中的项目加载到独立页面，供用户查看运行效果。',
        logo: {type: 'icon', name: 'IconEye'},
        category: 'editor',
        version: '0.1.0',
        requires: [previewProjectLoaderKey, routerKey, sessionKey, screenFitKey],
        provides: [],
        activate(context) {
            const previewProjectLoader = context.get(previewProjectLoaderKey);
            const router = context.get(routerKey);
            const {ScreenFit} = context.get(screenFitKey);
            const Preview = lazy(async () => {
                const [{default: Page}, createSession] = await Promise.all([
                    import('./DesignerViewPage.tsx'),
                    previewProjectLoader.prepare(),
                ]);
                return {default: () => <Page createSession={createSession} ScreenFit={ScreenFit}/>};
            });
            const routes = router.registerRoutes([
                {id: 'legacy:preview', path: '/preview', render: () => <Preview/>},
            ]);
            context.onStop(routes);
            context.onDispose(routes.dispose);
        },
    };
}
