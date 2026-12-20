/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {privateAssetAccessKey} from '@datavisool/sdk/plugin/contracts/privateAssetAccess';
import {IconCube} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {resources} from '@/shared/workbench/menuGroups.tsx';
import {createResourcePageServices} from '@/shared/workbench/pageServices.ts';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {agentToolsKey} from '@datavisool/sdk/plugin/contracts/agent';
import {createModelSearchTool} from './modelSearchTool.ts';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {globalModalKey} from '@datavisool/sdk/plugin/contracts/globalModal';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';
import {sessionKey} from '@datavisool/sdk/plugin/contracts/session';
import {workbenchPagesKey} from '@datavisool/sdk/plugin/contracts/workbenchPages';

const ThreeDModelResourceManagement = lazy(() => import('./ThreeDModelResourceManagement.tsx'));

export function createModelResourcePlugin(): Plugin {
    return {
        id: 'model-resource',
        name: '模型资源',
        description: '在工作台上传和维护可用于项目的三维模型资源。',
        logo: {type: 'icon', name: 'IconCube'},
        category: 'workbench',
        version: '0.1.0',
        requires: [privateAssetAccessKey, backendRequestKey, globalMessageKey, globalModalKey, i18nKey, sessionKey, workbenchPagesKey],
        runtimeRequires: [agentToolsKey],
        provides: [],
        activate(context) {
            context.onRuntimeService(agentToolsKey, tools => tools.register(createModelSearchTool(context.get(backendRequestKey))));
            const services = createResourcePageServices(context);
            registerWorkbenchPage(context, {
                key: 'modelResource', render: () => <ThreeDModelResourceManagement services={services}/>,
                menu: {label: '3D模型', order: 40, icon: <IconCube {...workbenchIconProps}/>, group: resources},
            });
        },
    };
}
