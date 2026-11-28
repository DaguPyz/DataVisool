/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconBrain} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {createWorkbenchPageServices} from '@/shared/workbench/pageServices.ts';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';

const AiModelManagement = lazy(() => import('./AiModelManagement.tsx'));

export function createAiModelManagementPlugin(): Plugin {
    return {
        id: 'ai-model-management',
        version: '0.1.0',
        requires: ['backendRequest', 'globalMessage', 'globalModal', 'i18n', 'session', 'workbenchPages'],
        provides: [],
        activate(context) {
            const services = createWorkbenchPageServices(context);
            registerWorkbenchPage(context, {
                key: 'aiModel', render: () => <AiModelManagement services={services}/>,
                menu: {label: 'AI模型管理', order: 70, icon: <IconBrain {...workbenchIconProps}/>},
            });
        },
    };
}
