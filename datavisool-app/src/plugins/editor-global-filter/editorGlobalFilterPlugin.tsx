/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {ColorFilter} from '@icon-park/react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/editorShell';
import {registerWorkspaceSetting} from '@/shared/designer/registerWorkspaceSetting.tsx';

export function createEditorGlobalFilterPlugin(): Plugin {
    return {
        id: 'editor-global-filter',
        version: '0.1.0',
        requires: ['editorShell'],
        provides: [],
        activate(context) {
            registerWorkspaceSetting(context, {
                id: 'project.global-filter',
                label: '全局滤镜',
                order: 42,
                icon: <ColorFilter theme="outline" size={19}/>,
                load: () => import('./GlobalFilterConfigImpl.tsx'),
            });
        },
    };
}
