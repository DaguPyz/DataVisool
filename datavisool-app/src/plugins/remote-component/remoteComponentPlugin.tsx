/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {privateAssetAccessKey} from '@datavisool/sdk/plugin/contracts/privateAssetAccess';
import {IconServer} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {createResourcePageServices} from '@/shared/workbench/pageServices.ts';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {globalModalKey} from '@datavisool/sdk/plugin/contracts/globalModal';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';
import {sessionKey} from '@datavisool/sdk/plugin/contracts/session';
import {workbenchPagesKey} from '@datavisool/sdk/plugin/contracts/workbenchPages';

const RemoteComponentManagement = lazy(() => import('./RemoteComponentManagement.tsx'));

export function createRemoteComponentPlugin(): Plugin {
    return {
        id: 'remote-component',
        name: '服务器组件',
        description: '在工作台管理服务器组件，供设计器加载使用。',
        logo: {type: 'icon', name: 'IconServer'},
        category: 'workbench',
        version: '0.1.0',
        requires: [privateAssetAccessKey, backendRequestKey, globalMessageKey, globalModalKey, i18nKey, sessionKey, workbenchPagesKey],
        provides: [],
        activate(context) {
            const services = createResourcePageServices(context);
            registerWorkbenchPage(context, {
                key: 'remoteComponent', render: () => <RemoteComponentManagement services={services}/>,
                menu: {label: '服务器组件', order: 50, icon: <IconServer {...workbenchIconProps}/>},
            });
        },
    };
}
