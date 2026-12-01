/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/projectLoading';
import type {} from '@datavisool/sdk/plugin/contracts/screenFit';

export function createProjectPreviewPlugin(): Plugin {
    return {
        id: 'project-preview',
        version: '0.1.0',
        requires: ['previewProjectLoader', 'router', 'session', 'screenFit'],
        provides: [],
        activate(context) {
            const {previewProjectLoader, router} = context;
            const {ScreenFit} = context.screenFit;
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
