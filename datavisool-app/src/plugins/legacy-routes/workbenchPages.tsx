/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {DynamicScriptsService} from '@datavisool/sdk/plugin/contracts/dynamicScripts';
import type {WorkbenchPageDefinition} from '@datavisool/sdk/plugin/contracts/workbenchPages';

const TemplateMarket = lazy(() => import('@/pages/home/template-market/TemplateMarket.tsx'));
const ResourceManagement = lazy(() => import('@/pages/home/resource-management/ResourceManagement.tsx'));
const ProjectSetting = lazy(() => import('@/pages/home/project-setting/ProjectSetting.tsx'));

export function createLegacyWorkbenchPages(dynamicScripts: DynamicScriptsService): readonly WorkbenchPageDefinition[] {
    return [
        {key: 'template', render: () => <TemplateMarket/>},
        {key: 'resource', render: () => <ResourceManagement/>},
        {
            key: 'projectSetting',
            renderDetail: ({id}) => <ProjectSetting {...dynamicScripts} projectId={id}/>,
        },
    ];
}
