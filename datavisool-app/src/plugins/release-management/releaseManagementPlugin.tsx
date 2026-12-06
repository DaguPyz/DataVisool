/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconSend} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {createWorkbenchPageServices} from '@/shared/workbench/pageServices.ts';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {globalModalKey} from '@datavisool/sdk/plugin/contracts/globalModal';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';
import {sessionKey} from '@datavisool/sdk/plugin/contracts/session';
import {workbenchPagesKey} from '@datavisool/sdk/plugin/contracts/workbenchPages';

const ReleaseManagement = lazy(() => import('./ReleaseManagement.tsx'));

export function createReleaseManagementPlugin(): Plugin {
    return {
        id: 'release-management',
        name: '发布管理',
        description: '在工作台查看和维护项目发布记录及其访问设置。',
        logo: {type: 'icon', name: 'IconSend'},
        category: 'workbench',
        version: '0.1.0',
        requires: [backendRequestKey, globalMessageKey, globalModalKey, i18nKey, sessionKey, workbenchPagesKey],
        provides: [],
        activate(context) {
            const services = createWorkbenchPageServices(context);
            registerWorkbenchPage(context, {
                key: 'releaseManagement', render: () => <ReleaseManagement services={services}/>,
                menu: {label: '发布管理', order: 60, icon: <IconSend {...workbenchIconProps}/>},
            });
        },
    };
}
