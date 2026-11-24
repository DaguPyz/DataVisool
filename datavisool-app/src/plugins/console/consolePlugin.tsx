/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {DashboardOne} from '@icon-park/react';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/projectCreation';
import {createSessionRequestOptions} from '@/api/sessionRequestOptions.ts';
import {registerWorkbenchPage} from '@/shared/workbench/registerWorkbenchPage.ts';
import {createI18nBinding} from '@/i18n/i18nBinding.ts';
import AuthFetchUtil from '@/util/AuthFetchUtil.ts';

const ConsoleDashboard = lazy(() => import('./ConsoleDashboard.tsx'));

/**
 * 在工作台首页展示项目、资源和发布概览，并提供新建项目入口。
 * @pluginDocs
 */
export function createConsolePlugin(): Plugin {
    return {
        id: 'console',
        version: '0.1.0',
        requires: ['i18n', 'projectCreation', 'router', 'session', 'workbenchPages'],
        provides: [],
        activate(context) {
            const i18n = createI18nBinding(context);
            const {projectCreation, router} = context;
            const requestOptions = createSessionRequestOptions(context);
            let acceptingOperations = true;
            const post = <T,>(path: string, data: unknown, signal: AbortSignal): Promise<T> =>
                AuthFetchUtil.post<T>(path, data, requestOptions(signal));
            const canOperate = () => acceptingOperations;
            const navigate = async (path: string) => {
                if (canOperate()) await router.navigate(path);
            };

            context.onStop({
                pause() { acceptingOperations = false; },
                cancel() { acceptingOperations = true; },
            });
            context.onDispose(() => {
                acceptingOperations = false;
            });

            registerWorkbenchPage(context, {
                key: 'console',
                render: () => <ConsoleDashboard {...i18n} post={post} openProjectCreation={projectCreation.open}
                                                canOperate={canOperate} navigate={navigate}/>,
                menu: {label: '控制台', order: 10, icon: <DashboardOne theme="outline" size={18} fill="currentColor"/>},
            });
        },
    };
}
