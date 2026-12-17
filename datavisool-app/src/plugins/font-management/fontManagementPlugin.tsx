/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {privateAssetAccessKey} from '@datavisool/sdk/plugin/contracts/privateAssetAccess';
import {IconFontSize} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {resources} from '@/shared/workbench/menuGroups.tsx';
import {createResourcePageServices} from '@/shared/workbench/pageServices.ts';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {globalModalKey} from '@datavisool/sdk/plugin/contracts/globalModal';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';
import {sessionKey} from '@datavisool/sdk/plugin/contracts/session';
import {workbenchPagesKey} from '@datavisool/sdk/plugin/contracts/workbenchPages';

const FontManagement = lazy(() => import('./FontManagement.tsx'));

export function createFontManagementPlugin(): Plugin {
    return {
        id: 'font-management',
        name: '字体管理',
        description: '上传和维护项目可用的字体资源。',
        logo: {type: 'icon', name: 'IconFontSize'},
        category: 'workbench',
        version: '0.1.0',
        requires: [privateAssetAccessKey, backendRequestKey, globalMessageKey, globalModalKey, i18nKey, sessionKey, workbenchPagesKey],
        provides: [],
        activate(context) {
            const services = createResourcePageServices(context);
            registerWorkbenchPage(context, {
                key: 'font', render: () => <FontManagement services={services}/>,
                menu: {label: '字体', order: 10, icon: <IconFontSize {...workbenchIconProps}/>, group: resources},
            });
        },
    };
}
