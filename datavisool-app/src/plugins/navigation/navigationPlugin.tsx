/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy, useSyncExternalStore} from 'react';
import {layoutResolvedKey} from '@datavisool/sdk/plugin/contracts/layout';
import type {RegionRegistration} from '@datavisool/sdk/plugin/contracts/workbenchLayout';
import type {NavigationMenuEntry, NavigationProps} from '@datavisool/sdk/plugin/contracts/navigation';
import {routeChangedKey} from '@datavisool/sdk/plugin/contracts/router';
import {sessionChangedKey, type RoleType} from '@datavisool/sdk/plugin/contracts/session';
import type {Plugin} from '@datavisool/sdk/plugin';

function isVisible(entry: NavigationMenuEntry, roles: readonly RoleType[]) {
    return !entry.roles || entry.roles.some(role => roles.includes(role));
}

/**
 * 从工作台页面表读取菜单，按用户角色筛选，并根据当前页面键更新高亮。
 * @pluginDocs
 */
export function createNavigationPlugin(): Plugin {
    const NavigationMenu = lazy(() => import('./NavigationMenu.tsx'));

    return {
        id: 'navigation',
        version: '0.1.0',
        requires: ['globalMessage', 'layout', 'router', 'session', 'workbenchPages'],
        provides: ['navigation'],
        activate(context) {
            const {router, session, workbenchPages} = context;
            const listeners = new Set<() => void>();
            let revision = 0;
            let accepting = true;

            const getRoles = () => session.getUserInfo()?.roles ?? [];
            const subscribe = (listener: () => void) => {
                listeners.add(listener);
                return () => { listeners.delete(listener); };
            };
            const notify = () => {
                revision++;
                for (const listener of listeners) listener();
            };
            const getRevision = () => revision;
            const canNavigate = () => accepting;
            const navigate = async (pageKey: string, locationKey: string | undefined) => {
                const entry = workbenchPages.getMenuEntries().find(item => item.pageKey === pageKey);
                if (accepting && entry && router.getLocation()?.key === locationKey && isVisible(entry, getRoles())) {
                    await router.navigate(workbenchPages.pathFor(pageKey));
                }
            };

            context.onDispose(context.on(routeChangedKey, notify));
            context.onDispose(context.on(sessionChangedKey, notify));
            context.onStop({
                pause() { accepting = false; },
                cancel() {
                    accepting = true;
                    notify();
                },
            });
            context.onDispose(() => {
                accepting = false;
                listeners.clear();
            });

            function Navigation({runTransition}: NavigationProps) {
                useSyncExternalStore(subscribe, getRevision);
                const roles = getRoles();
                const visible = workbenchPages.getMenuEntries().filter(entry => isVisible(entry, roles));
                const location = router.getLocation();
                return <NavigationMenu entries={visible} currentPage={workbenchPages.getPageKey(location)} locationKey={location?.key}
                                       navigate={navigate} canNavigate={canNavigate} runTransition={runTransition}/>;
            }

            let region: RegionRegistration | undefined;
            context.onDispose(context.on(layoutResolvedKey, ({sceneId}) => {
                if (sceneId === 'workbench') {
                    region = context.layout.resolveLayout('workbench').registerRegion('navigation', {
                        id: 'workbench-navigation', View: Navigation,
                    });
                }
            }));
            context.onDispose(() => region?.dispose());

            context.provide('navigation', {Navigation});
        },
    };
}
