/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconFontSize} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {resources} from '@/shared/workbench/menuGroups.tsx';
import {createWorkbenchPageServices} from '@/shared/workbench/pageServices.ts';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';

const FontManagement = lazy(() => import('./FontManagement.tsx'));

export function createFontManagementPlugin(): Plugin {
    return {
        id: 'font-management',
        version: '0.1.0',
        requires: ['backendRequest', 'globalMessage', 'globalModal', 'i18n', 'session', 'workbenchPages'],
        provides: [],
        activate(context) {
            const services = createWorkbenchPageServices(context);
            registerWorkbenchPage(context, {
                key: 'font', render: () => <FontManagement services={services}/>,
                menu: {label: '字体', order: 10, icon: <IconFontSize {...workbenchIconProps}/>, group: resources},
            });
        },
    };
}
