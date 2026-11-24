/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {WorkbenchPageDefinition} from '@datavisool/sdk/plugin/contracts/workbenchPages';

const TemplateMarket = lazy(() => import('@/pages/home/template-market/TemplateMarket.tsx'));
const ResourceManagement = lazy(() => import('@/pages/home/resource-management/ResourceManagement.tsx'));

export function createLegacyWorkbenchPages(): readonly WorkbenchPageDefinition[] {
    return [
        {key: 'template', render: () => <TemplateMarket/>},
        {key: 'resource', render: () => <ResourceManagement/>},
    ];
}
