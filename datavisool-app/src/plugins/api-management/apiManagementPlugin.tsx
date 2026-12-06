/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconApi} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {dataSources} from '@/shared/workbench/menuGroups.tsx';
import {createWorkbenchPageServices} from '@/shared/workbench/pageServices.ts';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {globalModalKey} from '@datavisool/sdk/plugin/contracts/globalModal';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';
import {sessionKey} from '@datavisool/sdk/plugin/contracts/session';
import {workbenchPagesKey} from '@datavisool/sdk/plugin/contracts/workbenchPages';

const ApiManagement = lazy(() => import('./ApiManagement.tsx'));

export function createApiManagementPlugin(): Plugin {
    return {
        id: 'api-management',
        name: 'API管理',
        description: '在工作台配置和维护可供项目使用的 API 数据源。',
        logo: {type: 'icon', name: 'IconApi'},
        category: 'workbench',
        version: '0.1.0',
        requires: [backendRequestKey, globalMessageKey, globalModalKey, i18nKey, sessionKey, workbenchPagesKey],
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
