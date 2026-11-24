/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy, useSyncExternalStore} from 'react';
import {brandLogoChangedKey} from '@datavisool/sdk/plugin/contracts/brand';
import {layoutResolvedKey} from '@datavisool/sdk/plugin/contracts/layout';
import {sessionChangedKey} from '@datavisool/sdk/plugin/contracts/session';
import type {RegionRegistration, WorkbenchRegionProps} from '@datavisool/sdk/plugin/contracts/workbenchLayout';
import type {WorkbenchAccountEntry} from '@datavisool/sdk/plugin/contracts/workbenchSidebar';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {LogoRevisions} from './WorkbenchBrand.tsx';

interface WorkbenchSidebarOptions {
    readonly loginPath: string;
}

/**
 * 向选中的工作台布局登记品牌与账号视图，并接收账号下拉菜单项。
 * @pluginDocs
 */
export function createWorkbenchSidebarPlugin({loginPath}: WorkbenchSidebarOptions): Plugin {
    const Brand = lazy(() => import('./WorkbenchBrand.tsx'));
    const Account = lazy(() => import('./WorkbenchAccount.tsx'));

    return {
        id: 'workbench-sidebar',
        version: '0.1.0',
        requires: ['globalMessage', 'layout', 'router', 'session', 'workbenchPages'],
        provides: ['workbenchSidebar'],
        activate(context) {
            const {router, session, layout, workbenchPages} = context;
            const accountGroups = new Set<readonly WorkbenchAccountEntry[]>();
            const brandListeners = new Set<() => void>();
            const accountListeners = new Set<() => void>();
            const requests = new AbortController();
            let logoRevisions: LogoRevisions = {};
            let sessionRevision = 0;
            let accepting = true;
            let logoRegion: RegionRegistration | undefined;
            let accountRegion: RegionRegistration | undefined;

            const canOperate = () => accepting;
            const getLogoRevisions = () => logoRevisions;
            const getSessionRevision = () => sessionRevision;
            const subscribeBrand = (listener: () => void) => {
                brandListeners.add(listener);
                return () => { brandListeners.delete(listener); };
            };
            const subscribeAccount = (listener: () => void) => {
                accountListeners.add(listener);
                return () => { accountListeners.delete(listener); };
            };

            function BrandRegion({compact}: WorkbenchRegionProps['logo']) {
                const revisions = useSyncExternalStore(subscribeBrand, getLogoRevisions);
                return <Brand compact={compact} logoRevisions={revisions}/>;
            }

            function AccountRegion({compact}: WorkbenchRegionProps['account']) {
                useSyncExternalStore(subscribeAccount, getSessionRevision);
                return <Account compact={compact} accountEntries={[...accountGroups].flat()} router={router} pathForPage={workbenchPages.pathFor} session={session}
                                loginPath={loginPath} signal={requests.signal} canOperate={canOperate}/>;
            }

            context.onDispose(context.on(brandLogoChangedKey, logo => {
                const revision = Math.max(Date.now(), (logoRevisions[logo] ?? 0) + 1);
                logoRevisions = {...logoRevisions, [logo]: revision};
                for (const listener of brandListeners) listener();
            }));
            context.onDispose(context.on(sessionChangedKey, () => {
                sessionRevision++;
                for (const listener of accountListeners) listener();
            }));
            context.onDispose(context.on(layoutResolvedKey, ({sceneId}) => {
                if (sceneId !== 'workbench') return;
                const workbench = layout.resolveLayout('workbench');
                logoRegion = workbench.registerRegion('logo', {id: 'workbench-logo', View: BrandRegion});
                accountRegion = workbench.registerRegion('account', {id: 'workbench-account', View: AccountRegion});
            }));

            context.onStop({
                pause() { accepting = false; },
                cancel() { accepting = true; },
            });
            context.onDispose(() => logoRegion?.dispose());
            context.onDispose(() => accountRegion?.dispose());
            context.onDispose(() => {
                accepting = false;
                requests.abort();
                brandListeners.clear();
                accountListeners.clear();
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
