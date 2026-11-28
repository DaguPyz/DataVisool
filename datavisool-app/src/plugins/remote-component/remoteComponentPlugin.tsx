/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconServer} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {createWorkbenchPageServices} from '@/shared/workbench/pageServices.ts';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';

const RemoteComponentManagement = lazy(() => import('./RemoteComponentManagement.tsx'));

export function createRemoteComponentPlugin(): Plugin {
    return {
        id: 'remote-component',
        version: '0.1.0',
        requires: ['backendRequest', 'globalMessage', 'globalModal', 'i18n', 'session', 'workbenchPages'],
        provides: [],
        activate(context) {
            const services = createWorkbenchPageServices(context);
            registerWorkbenchPage(context, {
                key: 'remoteComponent', render: () => <RemoteComponentManagement services={services}/>,
                menu: {label: '服务器组件', order: 50, icon: <IconServer {...workbenchIconProps}/>},
            });
        },
    };
}
