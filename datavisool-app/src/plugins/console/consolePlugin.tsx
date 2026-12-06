/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconDashboard} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {projectCreationKey} from '@datavisool/sdk/plugin/contracts/projectCreation';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {appPluginLoaderKey} from '@datavisool/sdk/plugin/contracts/appPluginLoader';
import {RoleType, sessionChangedKey, sessionKey} from '@datavisool/sdk/plugin/contracts/session';
import {registerWorkbenchPage} from '@/shared/workbench/registerWorkbenchPage.ts';
import {i18nKey, createI18nBinding} from '@datavisool/sdk/plugin/contracts/i18n';
import {routerKey} from '@datavisool/sdk/plugin/contracts/router';
import {workbenchPagesKey} from '@datavisool/sdk/plugin/contracts/workbenchPages';

const ConsoleDashboard = lazy(() => import('./ConsoleDashboard.tsx'));

/**
 * 在工作台首页展示项目、资源和发布概览，并提供新建项目入口。
 * @pluginDocs
 */
export function createConsolePlugin(): Plugin {
    return {
        id: 'console',
        name: '控制台',
        description: '在工作台首页展示项目、资源和发布概览，并提供新建项目入口。',
        logo: {type: 'icon', name: 'IconDashboard'},
        category: 'workbench',
        version: '0.1.0',
        requires: [appPluginLoaderKey, backendRequestKey, i18nKey, projectCreationKey, routerKey, sessionKey, workbenchPagesKey],
        provides: [],
        activate(context) {
            const i18n = createI18nBinding(context);
            const appPlugins = context.get(appPluginLoaderKey);
            const backendRequest = context.get(backendRequestKey);
            const projectCreation = context.get(projectCreationKey);
            const router = context.get(routerKey);
            const session = context.get(sessionKey);
            const pluginInventory = {
                canRead: () => session.getUserInfo()?.roles?.includes(RoleType.SYSTEM_ADMIN) ?? false,
                subscribeAccess: (listener: () => void) => context.on(sessionChangedKey, listener),
                async read(signal: AbortSignal) {
                    const installed = await appPlugins.listInstalled({signal, suppressErrorMessage: true});
                    if (!Array.isArray(installed)) throw new Error('Invalid installed plugin list response.');
                    return installed.length;
                },
            };
            let acceptingOperations = true;
            const post = <T,>(path: string, data: unknown, signal: AbortSignal): Promise<T | null> =>
                backendRequest.post<T>(path, data, {signal});
            const canOperate = () => acceptingOperations;
            const navigate = async (path: string) => {
                if (canOperate()) await router.navigate(path);
            };

            context.onStop({
                pause() { acceptingOperations = false; },
                cancel() { acceptingOperations = true; },
            });
            context.onDispose(() => {
                acceptingOperations = false;
            });

            registerWorkbenchPage(context, {
                key: 'console',
                render: () => <ConsoleDashboard {...i18n} post={post} pluginInventory={pluginInventory} openProjectCreation={projectCreation.open}
                                                canOperate={canOperate} navigate={navigate}/>,
                menu: {label: '控制台', order: 10, icon: <IconDashboard size={18}/>},
            });
        },
    };
}
