/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy, useSyncExternalStore} from 'react';
import {sessionKey, sessionChangedKey} from '@datavisool/sdk/plugin/contracts/session';
import {registerWorkbenchRegion, type WorkbenchRegionProps} from '@datavisool/sdk/plugin/contracts/workbenchLayout';
import {workbenchSidebarKey, type WorkbenchAccountEntry} from '@datavisool/sdk/plugin/contracts/workbenchSidebar';
import type {Plugin} from '@datavisool/sdk/plugin';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {layoutKey} from '@datavisool/sdk/plugin/contracts/layout';
import {routerKey} from '@datavisool/sdk/plugin/contracts/router';
import {workbenchPagesKey} from '@datavisool/sdk/plugin/contracts/workbenchPages';

interface WorkbenchAccountOptions {
    readonly loginPath: string;
}

/**
 * 向选中的工作台布局登记账号栏，显示当前用户，接收账号菜单项并处理退出登录。
 * @pluginDocs
 */
export function createWorkbenchAccountPlugin({loginPath}: WorkbenchAccountOptions): Plugin {
    const Account = lazy(() => import('./WorkbenchAccount.tsx'));

    return {
        id: 'workbench-account',
        name: '工作台账号菜单',
        description: '显示工作台的账号菜单、设置快捷入口和退出登录操作。',
        logo: {type: 'icon', name: 'IconUser'},
        category: 'workbench',
        version: '0.1.0',
        requires: [backendRequestKey, globalMessageKey, layoutKey, routerKey, sessionKey, workbenchPagesKey],
        provides: [workbenchSidebarKey],
        activate(context) {
            const router = context.get(routerKey);
            const session = context.get(sessionKey);
            const workbenchPages = context.get(workbenchPagesKey);
            const accountGroups = new Set<readonly WorkbenchAccountEntry[]>();
            const listeners = new Set<() => void>();
            const requests = new AbortController();
            let revision = 0;
            let accepting = true;

            const canOperate = () => accepting;
            const getRevision = () => revision;
            const notify = () => {
                revision++;
                for (const listener of listeners) listener();
            };
            const subscribe = (listener: () => void) => {
                listeners.add(listener);
                return () => { listeners.delete(listener); };
            };

            function AccountRegion({compact}: WorkbenchRegionProps['account']) {
                useSyncExternalStore(subscribe, getRevision);
                return <Account compact={compact} accountEntries={[...accountGroups].flat()} router={router}
                                pathForPage={workbenchPages.pathFor} session={session} loginPath={loginPath} backendRequest={context.get(backendRequestKey)}
                                signal={requests.signal} canOperate={canOperate}/>;
            }

            context.onDispose(context.on(sessionChangedKey, notify));
            registerWorkbenchRegion(context, 'account', {id: 'workbench-account', View: AccountRegion});

            context.onStop({
                pause() { accepting = false; },
                cancel() { accepting = true; },
            });
            context.onDispose(() => {
                accepting = false;
                requests.abort();
                listeners.clear();
                accountGroups.clear();
            });

            context.provide(workbenchSidebarKey, {
                registerAccountEntries(entries) {
                    if (!accepting || router.getLocation()) throw new Error('Register account entries before mounting the UI.');
                    const group = [...entries];
                    accountGroups.add(group);
                    const dispose = () => {
                        if (accountGroups.delete(group)) notify();
                    };
                    return {withdraw: dispose, dispose};
                },
            }, {registerAccountEntries: 'registration'});
        },
    };
}
