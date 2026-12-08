/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy, useSyncExternalStore} from 'react';
import {registerWorkbenchRegion} from '@datavisool/sdk/plugin/contracts/workbenchLayout';
import {navigationKey, type NavigationMenuEntry, type NavigationProps} from '@datavisool/sdk/plugin/contracts/navigation';
import {routerKey, routeChangedKey} from '@datavisool/sdk/plugin/contracts/router';
import {sessionKey, sessionChangedKey, type RoleType} from '@datavisool/sdk/plugin/contracts/session';
import type {Plugin} from '@datavisool/sdk/plugin';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {layoutKey} from '@datavisool/sdk/plugin/contracts/layout';
import {workbenchPagesKey} from '@datavisool/sdk/plugin/contracts/workbenchPages';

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
        name: '导航',
        description: '管理应用导航条目及其显示规则。',
        logo: {type: 'icon', name: 'IconMenu'},
        category: 'system',
        version: '0.1.0',
        requires: [globalMessageKey, layoutKey, routerKey, sessionKey, workbenchPagesKey],
        provides: [navigationKey],
        activate(context) {
            const router = context.get(routerKey);
            const session = context.get(sessionKey);
            const workbenchPages = context.get(workbenchPagesKey);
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

            function Navigation({compact, runTransition}: NavigationProps) {
                useSyncExternalStore(subscribe, getRevision);
                const roles = getRoles();
                const entries = useSyncExternalStore(workbenchPages.subscribe, workbenchPages.getMenuEntries);
                const visible = entries.filter(entry => isVisible(entry, roles));
                const location = router.getLocation();
                return <NavigationMenu entries={visible} currentPage={workbenchPages.getPageKey(location)} locationKey={location?.key}
                                       navigate={navigate} canNavigate={canNavigate} compact={compact} runTransition={runTransition}/>;
            }

            registerWorkbenchRegion(context, 'navigation', {id: 'workbench-navigation', View: Navigation, supportsCompact: true});

            context.provide(navigationKey, {Navigation});
        },
    };
}
