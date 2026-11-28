/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconApi} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {dataSources} from '@/shared/workbench/menuGroups.tsx';
import {createWorkbenchPageServices} from '@/shared/workbench/pageServices.ts';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';

const ApiManagement = lazy(() => import('./ApiManagement.tsx'));

export function createApiManagementPlugin(): Plugin {
    return {
        id: 'api-management',
        version: '0.1.0',
        requires: ['backendRequest', 'globalMessage', 'globalModal', 'i18n', 'session', 'workbenchPages'],
        provides: [],
        activate(context) {
            const services = createWorkbenchPageServices(context);
            registerWorkbenchPage(context, {
                key: 'api', render: () => <ApiManagement services={services}/>,
                menu: {label: 'API管理', order: 20, icon: <IconApi {...workbenchIconProps}/>, group: dataSources},
            });
        },
    };
}
