/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy, useSyncExternalStore} from 'react';
import {layoutResolvedKey} from '@datavisool/sdk/plugin/contracts/layout';
import {sessionChangedKey} from '@datavisool/sdk/plugin/contracts/session';
import type {RegionRegistration, WorkbenchRegionProps} from '@datavisool/sdk/plugin/contracts/workbenchLayout';
import type {WorkbenchAccountEntry} from '@datavisool/sdk/plugin/contracts/workbenchSidebar';
import type {Plugin} from '@datavisool/sdk/plugin';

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
        version: '0.1.0',
        requires: ['globalMessage', 'layout', 'router', 'session', 'workbenchPages'],
        provides: ['workbenchSidebar'],
        activate(context) {
            const {router, session, layout, workbenchPages} = context;
            const accountGroups = new Set<readonly WorkbenchAccountEntry[]>();
            const listeners = new Set<() => void>();
            const requests = new AbortController();
            let sessionRevision = 0;
            let accepting = true;
            let region: RegionRegistration | undefined;

            const canOperate = () => accepting;
            const getSessionRevision = () => sessionRevision;
            const subscribe = (listener: () => void) => {
                listeners.add(listener);
                return () => { listeners.delete(listener); };
            };

            function AccountRegion({compact}: WorkbenchRegionProps['account']) {
                useSyncExternalStore(subscribe, getSessionRevision);
                return <Account compact={compact} accountEntries={[...accountGroups].flat()} router={router}
                                pathForPage={workbenchPages.pathFor} session={session} loginPath={loginPath}
                                signal={requests.signal} canOperate={canOperate}/>;
            }

            context.onDispose(context.on(sessionChangedKey, () => {
                sessionRevision++;
                for (const listener of listeners) listener();
            }));
            context.onDispose(context.on(layoutResolvedKey, ({sceneId}) => {
                if (sceneId !== 'workbench') return;
                region = layout.resolveLayout('workbench').registerRegion('account', {id: 'workbench-account', View: AccountRegion});
            }));

            context.onStop({
                pause() { accepting = false; },
                cancel() { accepting = true; },
            });
            context.onDispose(() => region?.dispose());
            context.onDispose(() => {
                accepting = false;
                requests.abort();
                listeners.clear();
                accountGroups.clear();
            });

            context.provide('workbenchSidebar', {
                registerAccountEntries(entries) {
                    if (!accepting || router.getLocation()) throw new Error('Register account entries before mounting the UI.');
                    const group = [...entries];
                    if (group.length) accountGroups.add(group);
                    return {
                        prepare(scope) {
                            if (scope === 'plugin' && router.getLocation() && accountGroups.has(group)) {
                                throw new Error('Registered account entries stop with the mounted application.');
                            }
                        },
                        dispose() {
                            if (router.getLocation() && accountGroups.has(group)) {
                                throw new Error('Unmount the workbench before removing registered account entries.');
                            }
                            accountGroups.delete(group);
                        },
                    };
                },
            });
        },
    };
}
