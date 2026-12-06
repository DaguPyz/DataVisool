/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';

/** 显示编辑项目的品牌图标与名称。 */
export function createEditorProjectIdentityPlugin(): Plugin {
    return {
        id: 'editor-project-identity',
        name: '项目标题',
        description: '在编辑器顶部显示当前项目的名称。',
        logo: {type: 'icon', name: 'IconText'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorLayoutKey],
        provides: [],
        activate(context) {
            const View = lazy(() => import('./ProjectIdentity.tsx'));
            context.onDispose(context.get(editorLayoutKey).registerView('projectIdentity', View, this.id));
        },
    };
}
