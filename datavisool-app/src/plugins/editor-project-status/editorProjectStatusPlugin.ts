/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';

/** 显示当前项目名称、场景和图层数。 */
export function createEditorProjectStatusPlugin(): Plugin {
    return {
        id: 'editor-project-status',
        name: '项目状态',
        description: '在编辑器底部显示当前场景和图层数量。',
        logo: {type: 'icon', name: 'IconInfo'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorLayoutKey],
        provides: [],
        activate(context) {
            const View = lazy(() => import('./ProjectStatus.tsx'));
            context.onDispose(context.get(editorLayoutKey).registerView('projectStatus', View, this.id));
        },
    };
}
