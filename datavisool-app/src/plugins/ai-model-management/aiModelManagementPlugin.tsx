/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconBrain} from '@datavisool/icons';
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

const AiModelManagement = lazy(() => import('./AiModelManagement.tsx'));

export function createAiModelManagementPlugin(): Plugin {
    return {
        id: 'ai-model-management',
        name: 'AI模型管理',
        description: '配置工作台中的 AI 模型及其连接参数。',
        logo: {type: 'icon', name: 'IconBrain'},
        category: 'workbench',
        version: '0.1.0',
        requires: [backendRequestKey, globalMessageKey, globalModalKey, i18nKey, sessionKey, workbenchPagesKey],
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
