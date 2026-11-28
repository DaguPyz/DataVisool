/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconDatabaseSettings} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {dataSources} from '@/shared/workbench/menuGroups.tsx';
import {createWorkbenchPageServices} from '@/shared/workbench/pageServices.ts';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';

const DataBaseList = lazy(() => import('./DataBaseList.tsx'));

export function createDatabasePlugin(): Plugin {
    return {
        id: 'database',
        version: '0.1.0',
        requires: ['backendRequest', 'globalMessage', 'globalModal', 'i18n', 'session', 'workbenchPages'],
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
