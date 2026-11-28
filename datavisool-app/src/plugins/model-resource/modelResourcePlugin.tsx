/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconCube} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {resources} from '@/shared/workbench/menuGroups.tsx';
import {createWorkbenchPageServices} from '@/shared/workbench/pageServices.ts';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';

const ThreeDModelResourceManagement = lazy(() => import('./ThreeDModelResourceManagement.tsx'));

export function createModelResourcePlugin(): Plugin {
    return {
        id: 'model-resource',
        version: '0.1.0',
        requires: ['backendRequest', 'globalMessage', 'globalModal', 'i18n', 'session', 'workbenchPages'],
        provides: [],
        activate(context) {
            const services = createWorkbenchPageServices(context);
            registerWorkbenchPage(context, {
                key: 'modelResource', render: () => <ThreeDModelResourceManagement services={services}/>,
                menu: {label: '3D模型', order: 40, icon: <IconCube {...workbenchIconProps}/>, group: resources},
            });
        },
    };
}
