/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconBox, IconDatabase} from '@datavisool/icons';
import type {NavigationMenuGroup} from '@datavisool/sdk/plugin/contracts/navigation';
import {workbenchIconProps} from './registerWorkbenchPage.ts';

export const dataSources: NavigationMenuGroup = {
    key: 'datasource', label: '数据源管理', order: 30, icon: <IconDatabase {...workbenchIconProps}/>,
};

export const resources: NavigationMenuGroup = {
    key: 'resourceManagement', label: '资源管理', order: 40, icon: <IconBox {...workbenchIconProps}/>,
};
