/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {privateAssetAccessKey} from '@datavisool/sdk/plugin/contracts/privateAssetAccess';
import {useEffect, useState, useSyncExternalStore} from 'react';
import {SceneLayout} from '@/shared/components/SceneLayout.tsx';
import {notFoundPageKey} from '@datavisool/sdk/plugin/contracts/notFoundPage';
import {routerKey, homeRouteId, type RouteRenderContext, type RouterService} from '@datavisool/sdk/plugin/contracts/router';
import {registerWorkbenchRegion, type WorkbenchRouteViewProps} from '@datavisool/sdk/plugin/contracts/workbenchLayout';
import {workbenchPagesKey, type WorkbenchPageDefinition, type WorkbenchPagesService} from '@datavisool/sdk/plugin/contracts/workbenchPages';
import type {Plugin} from '@datavisool/sdk/plugin';
import {layoutKey} from '@datavisool/sdk/plugin/contracts/layout';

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
        name: '工作台路由',
        description: '挂载工作台路由并提供页面注册和访问检查。',
        logo: {type: 'icon', name: 'IconHome'},
        category: 'workbench',
        version: '0.1.0',
        requires: [privateAssetAccessKey, layoutKey, notFoundPageKey, routerKey],
        provides: [workbenchPagesKey],
        activate(context) {
            const layout = context.get(layoutKey);
            const notFoundPage = context.get(notFoundPageKey);
            const router = context.get(routerKey);
            const pages = new Map<string, WorkbenchPageDefinition>();
            const aliases = new Map<string, WorkbenchPageDefinition>();
            const listeners = new Set<() => void>();
            let menuEntries: ReturnType<WorkbenchPagesService['getMenuEntries']> | undefined;
            let notificationPending = false;
            let active = true;

            function pagesChanged() {
                menuEntries = undefined;
                if (notificationPending || !listeners.size) return;
                // Read the final page table after Visloom commits or rolls back all contributions.
                notificationPending = true;
                queueMicrotask(() => {
                    notificationPending = false;
                    for (const notify of listeners) notify();
                });
            }

            function findPage(key: string | undefined, id: string | undefined) {
                if (!key) return;
                const normalized = key.toLowerCase();
                const page = pages.get(normalized) ?? aliases.get(normalized);
                return (id === undefined ? page?.render : page?.renderDetail) ? page : undefined;
            }

            const workbenchPages: WorkbenchPagesService = {
                registerPage(page) {
                    if (!active) throw new Error('The workbench page registry is stopped.');
                    const registeredBeforeMount = !router.getLocation();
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
                    pagesChanged();
                    return {
                        prepare(scope) {
                            if (registeredBeforeMount && scope === 'plugin' && router.getLocation() && pages.get(normalized) === entry) {
                                throw new Error('Registered workbench pages stop with the mounted application.');
                            }
                        },
                        dispose() {
                            if (pages.get(normalized) !== entry) return;
                            if (registeredBeforeMount && router.getLocation()) throw new Error('Unmount the UI before removing workbench pages.');
                            pages.delete(normalized);
                            for (const alias of registeredKeys) aliases.delete(alias);
                            pagesChanged();
                        },
                    };
                },
                subscribe(listener) {
                    listeners.add(listener);
                    return () => { listeners.delete(listener); };
                },
                getMenuEntries: () => menuEntries ??= [...pages.values()].flatMap(({key, menu}) => menu ? [{...menu, pageKey: key}] : []),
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
            context.provide(workbenchPagesKey, workbenchPages, {registerPage: 'registration'});

            function PrivatePage(props: RouteRenderContext) {
                const [ready, setReady] = useState(false);
                const [failed, setFailed] = useState(false);
                useEffect(() => {
                    let active = true;
                    context.get(privateAssetAccessKey).prepare().then(
                        () => { if (active) setReady(true); },
                        () => { if (active) setFailed(true); },
                    );
                    return () => { active = false; };
                }, []);
                if (failed) return <button onClick={() => window.location.reload()}>重新加载</button>;
                return ready ? <WorkbenchPage {...props}/> : null;
            }

            function WorkbenchPage({params: {page: key, id}, location}: RouteRenderContext) {
                useSyncExternalStore(workbenchPages.subscribe, workbenchPages.getMenuEntries);
                // The default page is registered by another plugin during activation.
                workbenchPages.pathFor(homePage);
                const page = findPage(key, id);
                if (!page) return notFoundPage.render();
                if (page.key.toLowerCase() !== key?.toLowerCase()) {
                    const to = pagePath(page.key, id) + location.search + location.hash;
                    return <PageRedirect to={to} navigate={router.navigate}/>;
                }
                const outlet = id === undefined ? page.render?.({location}) : page.renderDetail?.({location, id});
                return <SceneLayout service={layout} sceneId="workbench">
                    {({View}) => <View outlet={outlet} location={location}/>}
                </SceneLayout>;
            }

            const routes = router.registerRoutes([
                {id: homeRouteId, path: '/home', redirectTo: pagePath(homePage)},
                {
                    id: pageRouteId,
                    path: '/home/:page/:id?',
                    render: props => <PrivatePage {...props}/>,
                },
            ], [loginPath]);

            context.onStop(routes);
            context.onDispose(routes.dispose);
            context.onDispose(() => {
                active = false;
                pages.clear();
                aliases.clear();
                listeners.clear();
            });

            registerWorkbenchRegion(context, 'content', {id: 'workbench-content', View: WorkbenchContent});
        },
    };
}
