/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {dynamicScriptsKey} from '@datavisool/sdk/plugin/contracts/dynamicScripts';
import {registerWorkbenchPage} from '@/shared/workbench/registerWorkbenchPage.ts';
import {workbenchPagesKey} from '@datavisool/sdk/plugin/contracts/workbenchPages';

const ProjectSetting = lazy(() => import('./ProjectSetting.tsx'));

/**
 * 注册工作台项目设置页，并按地址中的项目 ID 显示动态脚本管理页签。
 * @pluginDocs
 */
export function createProjectSettingPlugin(): Plugin {
    return {
        id: 'project-setting',
        name: '项目设置',
        description: '提供项目级设置页面，包括项目动态脚本配置。',
        logo: {type: 'icon', name: 'IconSettings'},
        category: 'workbench',
        version: '0.1.0',
        requires: [dynamicScriptsKey, workbenchPagesKey],
        provides: [],
        activate(context) {
            const {ScriptList} = context.get(dynamicScriptsKey);
            registerWorkbenchPage(context, {
                key: 'projectSetting',
                renderDetail: ({id}) => <ProjectSetting ScriptList={ScriptList} projectId={id}/>,
            });
        },
    };
}
