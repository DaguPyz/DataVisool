/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconUser} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {RoleType} from '@datavisool/sdk/plugin/contracts/session';
import {createWorkbenchPageServices} from '@/shared/workbench/pageServices.ts';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';

const UserManagement = lazy(() => import('./UserManagement.tsx'));

export function createUserManagementPlugin(): Plugin {
    return {
        id: 'user-management',
        version: '0.1.0',
        requires: ['backendRequest', 'globalMessage', 'globalModal', 'i18n', 'session', 'workbenchPages'],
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
