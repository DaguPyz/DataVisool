/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {DesignerMode} from '@datavisool/sdk/types';

export function createProjectPreviewPlugin(): Plugin {
    return {
        id: 'project-preview',
        version: '0.1.0',
        requires: ['designerRuntime', 'router', 'session'],
        provides: [],
        activate(context) {
            const {designerRuntime, router} = context;
            const Preview = lazy(async () => {
                const [{default: Page}, createSession] = await Promise.all([
                    import('./DesignerViewPage.tsx'),
                    designerRuntime.prepare(DesignerMode.PREVIEW),
                ]);
                return {default: () => <Page createSession={createSession}/>};
            });
            const routes = router.registerRoutes([
                {id: 'legacy:preview', path: '/preview', render: () => <Preview/>},
            ]);
            context.onStop(routes);
            context.onDispose(routes.dispose);
        },
    };
}
