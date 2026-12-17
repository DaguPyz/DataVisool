/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {privateAssetAccessKey} from '@datavisool/sdk/plugin/contracts/privateAssetAccess';
import {IconCodeFile} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {dynamicScriptsKey, type DynamicScriptListProps, type DynamicScriptResource} from '@datavisool/sdk/plugin/contracts/dynamicScripts';
import {resources} from '@/shared/workbench/menuGroups.tsx';
import {createResourcePageServices} from '@/shared/workbench/pageServices.ts';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {globalModalKey} from '@datavisool/sdk/plugin/contracts/globalModal';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';
import {sessionKey} from '@datavisool/sdk/plugin/contracts/session';
import {workbenchPagesKey} from '@datavisool/sdk/plugin/contracts/workbenchPages';

const DynamicScriptList = lazy(() => import('./DynamicScriptList.tsx'));

export function createDynamicScriptPlugin(): Plugin {
    return {
        id: 'dynamic-script',
        name: '动态脚本管理',
        description: '在工作台配置动态脚本，并向项目提供脚本访问能力。',
        logo: {type: 'icon', name: 'IconCodeFile'},
        category: 'workbench',
        version: '0.1.0',
        requires: [privateAssetAccessKey, backendRequestKey, globalMessageKey, globalModalKey, i18nKey, sessionKey, workbenchPagesKey],
        provides: [dynamicScriptsKey],
        activate(context) {
            const services = createResourcePageServices(context);
            function ScriptList(props: DynamicScriptListProps) {
                return <DynamicScriptList {...props} services={services}/>;
            }
            context.provide(dynamicScriptsKey, {
                ScriptList,
                async listResources(signal) {
                    const records = await services.get<DynamicScriptResource[]>('/api/dynamicScript/list', {signal});
                    if (!records) throw new Error('无法读取动态脚本');
                    return records.filter(item => item?.url).map(({name, url}) => {
                        if (!url.startsWith('/') || url.startsWith('//')) return {name, url};
                        return {
                            name, url,
                            async readText(signal: AbortSignal) {
                                const response = await fetch(url, {mode: 'same-origin', credentials: 'omit', redirect: 'error', signal});
                                if (!response.ok) throw new Error('无法读取脚本 ' + name);
                                return response.text();
                            },
                        };
                    });
                },
            });
            registerWorkbenchPage(context, {
                key: 'dynamicScript',
                render: () => <DynamicScriptList title="动态脚本管理" variant="resource" services={services} workbenchPage/>,
                menu: {label: '动态脚本', order: 20, icon: <IconCodeFile {...workbenchIconProps}/>, group: resources},
            });
        },
    };
}
