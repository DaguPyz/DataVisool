/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useEffect} from 'react';
import {layoutResolvedKey} from '@datavisool/sdk/plugin/contracts/layout';
import type {} from '@datavisool/sdk/plugin/contracts/notFoundPage';
import {homeRouteId, type RouterService} from '@datavisool/sdk/plugin/contracts/router';
import type {WorkbenchRouteViewProps, RegionRegistration} from '@datavisool/sdk/plugin/contracts/workbenchLayout';
import type {WorkbenchPageDefinition, WorkbenchPagesService} from '@datavisool/sdk/plugin/contracts/workbenchPages';
import type {Plugin} from '@datavisool/sdk/plugin';

const pageRouteId = 'app:home-page';

interface WorkbenchRouteOptions {
    readonly homePage: string;
    readonly loginPath: string;
}

function WorkbenchContent({outlet}: WorkbenchRouteViewProps) {
    return <>{outlet}</>;
}

function PageRedirect({to, navigate}: {to: string; navigate: RouterService['navigate']}) {
    useEffect(() => { void navigate(to, {replace: true}); }, [to, navigate]);
    return null;
}

function pagePath(key: string, id?: string) {
    return '/home/' + encodeURIComponent(key) + (id === undefined ? '' : '/' + encodeURIComponent(id));
}

/**
 * 通过扁平路由读取页面键，从工作台页面表取出视图，交给选中的布局渲染。
 * @pluginDocs
 */
export function createWorkbenchRoutePlugin({homePage, loginPath}: WorkbenchRouteOptions): Plugin {
    return {
        id: 'workbench-route',
        version: '0.1.0',
        requires: ['layout', 'notFoundPage', 'router'],
        provides: ['workbenchPages'],
        activate(context) {
            const {layout, notFoundPage, router} = context;
            const pages = new Map<string, WorkbenchPageDefinition>();
            const aliases = new Map<string, WorkbenchPageDefinition>();
            let active = true;

            function findPage(key: string | undefined, id: string | undefined) {
                if (!key) return;
                const normalized = key.toLowerCase();
                const page = pages.get(normalized) ?? aliases.get(normalized);
                return (id === undefined ? page?.render : page?.renderDetail) ? page : undefined;
            }

            const workbenchPages: WorkbenchPagesService = {
                registerPage(page) {
                    if (!active || router.getLocation()) throw new Error('Register workbench pages before mounting the UI.');
                    const registeredKeys = new Set<string>();
                    for (const key of [page.key, ...(page.aliases ?? [])]) {
                        if (!/^[a-z0-9_-]+$/i.test(key)) throw new Error(`Invalid workbench page key '${key}'.`);
                        const normalized = key.toLowerCase();
                        if (registeredKeys.has(normalized) || pages.has(normalized) || aliases.has(normalized)) {
                            throw new Error(`Duplicate workbench page key or alias '${key}'.`);
                        }
                        registeredKeys.add(normalized);
                    }

                    const normalized = page.key.toLowerCase();
                    const entry = {...page};
                    pages.set(normalized, entry);
                    registeredKeys.delete(normalized);
                    for (const alias of registeredKeys) aliases.set(alias, entry);
                    return {
                        prepare(scope) {
                            if (scope === 'plugin' && router.getLocation() && pages.get(normalized) === entry) {
                                throw new Error('Registered workbench pages stop with the mounted application.');
                            }
                        },
                        dispose() {
                            if (pages.get(normalized) !== entry) return;
                            if (router.getLocation()) throw new Error('Unmount the UI before removing workbench pages.');
                            pages.delete(normalized);
                            for (const alias of registeredKeys) aliases.delete(alias);
                        },
                    };
                },
                getMenuEntries: () => [...pages.values()].flatMap(({key, menu}) => menu ? [{...menu, pageKey: key}] : []),
                getPageKey(location) {
                    if (!location?.matchedRouteIds.includes(pageRouteId)) return;
                    return findPage(location.params?.page, location.params?.id)?.key;
                },
                pathFor(pageKey, id) {
                    const page = findPage(pageKey, id);
                    if (!page) throw new Error(`Workbench page '${pageKey}' is not available.`);
                    return pagePath(page.key, id);
                },
            };
            context.provide('workbenchPages', workbenchPages);

            const routes = router.registerRoutes([
                {id: homeRouteId, path: '/home', redirectTo: pagePath(homePage)},
                {
                    id: pageRouteId,
                    path: '/home/:page/:id?',
                    render: ({params: {page: key, id}, location}) => {
                        const page = findPage(key, id);
                        if (!page) return notFoundPage.render();
                        if (page.key.toLowerCase() !== key?.toLowerCase()) {
                            const to = pagePath(page.key, id) + location.search + location.hash;
                            return <PageRedirect to={to} navigate={router.navigate}/>;
                        }
                        const {View} = layout.resolveLayout('workbench');
                        const outlet = id === undefined ? page.render?.({location}) : page.renderDetail?.({location, id});
                        return <View outlet={outlet} location={location}/>;
                    },
                },
            ], [loginPath]);

            context.onStop(routes);
            context.onDispose(routes.dispose);
            context.onDispose(() => {
                active = false;
                pages.clear();
                aliases.clear();
            });

            let content: RegionRegistration | undefined;
            context.onDispose(context.on(layoutResolvedKey, ({sceneId}) => {
                if (sceneId !== 'workbench') return;
                workbenchPages.pathFor(homePage);
                content = layout.resolveLayout('workbench').registerRegion('content', {
                    id: 'workbench-content', View: WorkbenchContent,
                });
            }));
            context.onDispose(() => content?.dispose());
        },
    };
}
