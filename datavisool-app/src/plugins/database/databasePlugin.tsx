/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconDatabaseSettings} from '@datavisool/icons';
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

const DataBaseList = lazy(() => import('./DataBaseList.tsx'));

export function createDatabasePlugin(): Plugin {
    return {
        id: 'database',
        name: '数据库管理',
        description: '在工作台维护数据库连接及相关数据源配置。',
        logo: {type: 'icon', name: 'IconDatabaseSettings'},
        category: 'workbench',
        version: '0.1.0',
        requires: [backendRequestKey, globalMessageKey, globalModalKey, i18nKey, sessionKey, workbenchPagesKey],
        provides: [],
        activate(context) {
            const services = createWorkbenchPageServices(context);
            registerWorkbenchPage(context, {
                key: 'database', render: () => <DataBaseList services={services}/>,
                menu: {label: '数据库管理', order: 10, icon: <IconDatabaseSettings {...workbenchIconProps}/>, group: dataSources},
            });
        },
    };
}
