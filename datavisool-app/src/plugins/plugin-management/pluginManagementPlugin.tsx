/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {lazy} from 'react';
import {IconPuzzle} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {appPluginLoaderKey} from '@datavisool/sdk/plugin/contracts/appPluginLoader';
import {sessionKey, RoleType} from '@datavisool/sdk/plugin/contracts/session';
import {workbenchPagesKey} from '@datavisool/sdk/plugin/contracts/workbenchPages';
import {LocalizedText} from '@datavisool/ui/basic';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';

const Management = lazy(() => import('./PluginManagement.tsx'));

export function createPluginManagementPlugin(): Plugin {
    return {
        id: 'plugin-management', name: '插件管理', category: 'workbench', version: '0.1.0',
        description: '在工作台查看内置与外部插件，并管理外部插件的安装和运行。',
        logo: {type: 'icon', name: 'IconPuzzle'},
        requires: [appPluginLoaderKey, sessionKey, workbenchPagesKey], provides: [],
        activate(context) {
            const loader = context.get(appPluginLoaderKey);
            const session = context.get(sessionKey);
            registerWorkbenchPage(context, {
                key: 'plugins',
                menu: {label: '插件管理', order: 85, icon: <IconPuzzle {...workbenchIconProps}/>, roles: [RoleType.SYSTEM_ADMIN]},
                render: () => session.getUserInfo()?.roles.includes(RoleType.SYSTEM_ADMIN)
                    ? <Management loader={loader}/> : <LocalizedText source="无权访问此页面"/>,
            });
        },
    };
}
