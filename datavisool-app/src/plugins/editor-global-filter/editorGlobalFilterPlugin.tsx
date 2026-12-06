/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconColorFilter} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorShellKey} from '@datavisool/sdk/plugin/contracts/editorShell';
import {editorToolbarKey} from '@datavisool/sdk/plugin/contracts/editorToolbar';
import {registerWorkspaceSetting} from '@/shared/designer/registerWorkspaceSetting.tsx';

export function createEditorGlobalFilterPlugin(): Plugin {
    return {
        id: 'editor-global-filter',
        name: '全局过滤器',
        description: '在编辑器中配置可跨组件使用的全局过滤器。',
        logo: {type: 'icon', name: 'IconColorFilter'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorShellKey],
        runtimeRequires: [editorToolbarKey],
        provides: [],
        activate(context) {
            registerWorkspaceSetting(context, {
                id: 'project.global-filter',
                label: '全局滤镜',
                order: 42,
                icon: <IconColorFilter size={19}/>,
                load: () => import('./GlobalFilterConfigImpl.tsx'),
            });
        },
    };
}
