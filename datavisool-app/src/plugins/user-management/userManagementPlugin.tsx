/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconUser} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {sessionKey, RoleType} from '@datavisool/sdk/plugin/contracts/session';
import {createWorkbenchPageServices} from '@/shared/workbench/pageServices.ts';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {globalModalKey} from '@datavisool/sdk/plugin/contracts/globalModal';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';
import {workbenchPagesKey} from '@datavisool/sdk/plugin/contracts/workbenchPages';

const UserManagement = lazy(() => import('./UserManagement.tsx'));

export function createUserManagementPlugin(): Plugin {
    return {
        id: 'user-management',
        name: '用户管理',
        description: '在工作台查看和管理系统用户。',
        logo: {type: 'icon', name: 'IconUsers'},
        category: 'workbench',
        version: '0.1.0',
        requires: [backendRequestKey, globalMessageKey, globalModalKey, i18nKey, sessionKey, workbenchPagesKey],
        provides: [],
        activate(context) {
            const services = createWorkbenchPageServices(context);
            registerWorkbenchPage(context, {
                key: 'user', render: () => <UserManagement services={services}/>,
                menu: {label: '用户管理', order: 80, icon: <IconUser {...workbenchIconProps}/>, roles: [RoleType.SYSTEM_ADMIN]},
            });
        },
    };
}
