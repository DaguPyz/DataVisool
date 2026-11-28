/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconSend} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {createWorkbenchPageServices} from '@/shared/workbench/pageServices.ts';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';

const ReleaseManagement = lazy(() => import('./ReleaseManagement.tsx'));

export function createReleaseManagementPlugin(): Plugin {
    return {
        id: 'release-management',
        version: '0.1.0',
        requires: ['backendRequest', 'globalMessage', 'globalModal', 'i18n', 'session', 'workbenchPages'],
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
