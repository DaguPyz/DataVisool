/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconFilm} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {resources} from '@/shared/workbench/menuGroups.tsx';
import {createWorkbenchPageServices} from '@/shared/workbench/pageServices.ts';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';

const VideoResourceManagement = lazy(() => import('./VideoResourceManagement.tsx'));

export function createVideoResourcePlugin(): Plugin {
    return {
        id: 'video-resource',
        version: '0.1.0',
        requires: ['backendRequest', 'globalMessage', 'globalModal', 'i18n', 'session', 'workbenchPages'],
        provides: [],
        activate(context) {
            const services = createWorkbenchPageServices(context);
            registerWorkbenchPage(context, {
                key: 'videoResource', render: () => <VideoResourceManagement services={services}/>,
                menu: {label: '视频', order: 30, icon: <IconFilm {...workbenchIconProps}/>, group: resources},
            });
        },
    };
}
