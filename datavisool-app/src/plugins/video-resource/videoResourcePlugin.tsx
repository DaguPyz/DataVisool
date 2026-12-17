/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {privateAssetAccessKey} from '@datavisool/sdk/plugin/contracts/privateAssetAccess';
import {IconFilm} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {resources} from '@/shared/workbench/menuGroups.tsx';
import {createResourcePageServices} from '@/shared/workbench/pageServices.ts';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {globalModalKey} from '@datavisool/sdk/plugin/contracts/globalModal';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';
import {sessionKey} from '@datavisool/sdk/plugin/contracts/session';
import {workbenchPagesKey} from '@datavisool/sdk/plugin/contracts/workbenchPages';

const VideoResourceManagement = lazy(() => import('./VideoResourceManagement.tsx'));

export function createVideoResourcePlugin(): Plugin {
    return {
        id: 'video-resource',
        name: '视频资源',
        description: '在工作台上传和维护可用于项目的视频资源。',
        logo: {type: 'icon', name: 'IconFilm'},
        category: 'workbench',
        version: '0.1.0',
        requires: [privateAssetAccessKey, backendRequestKey, globalMessageKey, globalModalKey, i18nKey, sessionKey, workbenchPagesKey],
        provides: [],
        activate(context) {
            const services = createResourcePageServices(context);
            registerWorkbenchPage(context, {
                key: 'videoResource', render: () => <VideoResourceManagement services={services}/>,
                menu: {label: '视频', order: 30, icon: <IconFilm {...workbenchIconProps}/>, group: resources},
            });
        },
    };
}
