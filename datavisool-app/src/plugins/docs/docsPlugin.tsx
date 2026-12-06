/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {routerKey, type RouteRenderContext} from '@datavisool/sdk/plugin/contracts/router';
import type {Plugin} from '@datavisool/sdk/plugin';
import {i18nKey, createI18nBinding} from '@datavisool/sdk/plugin/contracts/i18n';

interface DocsPluginOptions {
    readonly workbenchPath?: string;
}

export function createDocsPlugin({workbenchPath}: DocsPluginOptions = {}): Plugin {
    const DocsPage = lazy(() => import('./DocsPage.tsx'));
    const LegacyDocsRedirect = lazy(() => import('./LegacyDocsRedirect.tsx'));

    return {
        id: 'docs',
        name: '使用文档',
        description: '提供使用文档的浏览、搜索和站内入口。',
        logo: {type: 'icon', name: 'IconBookOpen'},
        category: 'workbench',
        version: '0.1.0',
        requires: [i18nKey, routerKey],
        provides: [],
        activate(context) {
            const router = context.get(routerKey);
            const i18n = createI18nBinding(context);
            const redirect = ({location}: RouteRenderContext) => (
                <LegacyDocsRedirect location={location} navigate={router.navigate} i18n={i18n}/>
            );
            const registration = router.registerRoutes([
                {id: 'docs:root', path: '/docs', render: redirect},
                {
                    id: 'docs:zh-cn',
                    path: '/docs/zh-cn/*',
                    render: route => new URLSearchParams(route.location.search).has('legacy')
                        ? redirect(route)
                        : <DocsPage workbenchPath={workbenchPath} location={route.location} router={router} i18n={i18n}/>,
                },
                {id: 'docs:legacy', path: '/docs/*', render: redirect},
            ], workbenchPath ? [workbenchPath] : []);
            context.onStop(registration);
            context.onDispose(registration.dispose);
        },
    };
}
