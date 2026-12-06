/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy, useCallback, useSyncExternalStore} from 'react';
import {routerKey, routeChangedKey, type RouteLocation} from '@datavisool/sdk/plugin/contracts/router';
import {sessionKey, RoleType, sessionChangedKey, type IUserInfo} from '@datavisool/sdk/plugin/contracts/session';
import type {Plugin} from '@datavisool/sdk/plugin';
import {useScopedRequests} from '@/util/useScopedRequests.ts';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {uiKey} from '@datavisool/sdk/plugin/contracts/ui';
import {workbenchPagesKey} from '@datavisool/sdk/plugin/contracts/workbenchPages';

interface UpdateScope {
    readonly revision: number;
    readonly userId: string;
    readonly token: string;
    readonly requests: AbortController;
}

/**
 * 在应用根层向进入工作台的系统管理员提示 Web 更新，离开工作台或切换会话时取消请求。
 * @pluginDocs
 */
export function createWebUpdatePlugin(): Plugin {
    const WebUpdateNotice = lazy(() => import('./WebUpdateNotice.tsx'));
    return {
        id: 'web-update',
        name: '应用更新',
        description: '检查 Web 应用更新并提示用户加载新版本。',
        logo: {type: 'icon', name: 'IconRefresh'},
        category: 'system',
        version: '0.1.0',
        requires: [backendRequestKey, routerKey, sessionKey, uiKey, workbenchPagesKey],
        provides: [],
        activate(context) {
            const router = context.get(routerKey);
            const session = context.get(sessionKey);
            const ui = context.get(uiKey);
            const workbenchPages = context.get(workbenchPagesKey);
            const listeners = new Set<() => void>();
            let scope: UpdateScope | null | undefined;
            let revision = 0;
            let accepting = true;

            function getEligibleUser(location: RouteLocation | undefined): IUserInfo | null {
                if (!workbenchPages.getPageKey(location)) return null;
                const user = session.getUserInfo();
                return user?.token && user.roles?.includes(RoleType.SYSTEM_ADMIN) ? user : null;
            }

            function syncScope(location = router.getLocation()) {
                const user = getEligibleUser(location);
                if (scope !== undefined && scope?.token === user?.token && scope?.userId === user?.id) return;
                scope?.requests.abort();
                scope = user ? {revision: ++revision, userId: user.id, token: user.token, requests: new AbortController()} : null;
            }

            const notify = (location?: RouteLocation) => {
                const previous = scope;
                syncScope(location);
                if (previous === scope) return;
                for (const listener of listeners) listener();
            };
            const getScope = () => {
                if (scope === undefined) syncScope();
                return scope ?? null;
            };
            const subscribe = (listener: () => void) => {
                listeners.add(listener);
                return () => { listeners.delete(listener); };
            };

            function canOperate(current: UpdateScope) {
                const user = getEligibleUser(router.getLocation());
                return accepting && scope === current && user?.token === current.token && user.id === current.userId;
            }

            function ActiveNotice({current}: {readonly current: UpdateScope}) {
                const isCurrent = useCallback(() => canOperate(current), [current]);
                const beginRequest = useScopedRequests(current.requests.signal, isCurrent);
                return <WebUpdateNotice backendRequest={context.get(backendRequestKey)} beginRequest={beginRequest}/>;
            }

            function Overlay() {
                const current = useSyncExternalStore(subscribe, getScope);
                return current && <ActiveNotice key={current.revision} current={current}/>;
            }

            context.onDispose(context.on(routeChangedKey, notify));
            context.onDispose(context.on(sessionChangedKey, () => notify()));
            const overlay = ui.registerOverlay({id: 'web-update', View: Overlay});
            context.onStop({
                pause() { accepting = false; },
                cancel() { accepting = true; },
            });
            context.onDispose(() => {
                accepting = false;
                scope?.requests.abort();
                scope = null;
                overlay.dispose();
                listeners.clear();
            });
        },
    };
}
