/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconFolder} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {projectCreationKey} from '@datavisool/sdk/plugin/contracts/projectCreation';
import {routerKey, type RouterService} from '@datavisool/sdk/plugin/contracts/router';
import {BaseApi} from '@/api/engineering/BaseApi.ts';
import {registerWorkbenchPage} from '@/shared/workbench/registerWorkbenchPage.ts';
import {i18nKey, createI18nBinding} from '@datavisool/sdk/plugin/contracts/i18n';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {workbenchPagesKey} from '@datavisool/sdk/plugin/contracts/workbenchPages';

const ProjectList = lazy(() => import('./ProjectList.tsx'));

/**
 * 展示和管理项目列表，提供搜索、分页、项目维护和设计器入口。
 * @pluginDocs
 */
export function createProjectListPlugin(): Plugin {
    return {
        id: 'project-list',
        name: '项目列表',
        description: '在工作台浏览和管理已有项目。',
        logo: {type: 'icon', name: 'IconFolder'},
        category: 'workbench',
        version: '0.1.0',
        requires: [backendRequestKey, globalMessageKey, i18nKey, projectCreationKey, routerKey, workbenchPagesKey],
        provides: [],
        activate(context) {
            const projectCreation = context.get(projectCreationKey);
            const router = context.get(routerKey);
            const i18n = createI18nBinding(context);
            const baseApi = new BaseApi(context.get(backendRequestKey));
            const pendingWrites = new Set<Promise<unknown>>();
            let acceptingOperations = true;
            const canOperate = () => acceptingOperations;
            const navigate: RouterService['navigate'] = async (path, options) => {
                if (canOperate()) await router.navigate(path, options);
            };
            const trackWrite = async <T,>(request: Promise<T>): Promise<T> => {
                pendingWrites.add(request);
                try {
                    return await request;
                } finally {
                    pendingWrites.delete(request);
                }
            };

            context.onStop({
                pause() { acceptingOperations = false; },
                async prepare() { await Promise.allSettled(pendingWrites); },
                cancel() { acceptingOperations = true; },
            });
            context.onDispose(() => { acceptingOperations = false; });

            registerWorkbenchPage(context, {
                key: 'server',
                render: () => <ProjectList {...i18n} baseApi={baseApi} trackWrite={trackWrite}
                                            openProjectCreation={projectCreation.open} canOperate={canOperate} navigate={navigate}/>,
                menu: {label: '项目列表', order: 20, icon: <IconFolder size={18}/>},
            });
        },
    };
}
