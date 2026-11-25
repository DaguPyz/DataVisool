/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/editorShell';

/** 显示当前项目名称、场景和图层数。 */
export function createEditorProjectStatusPlugin(): Plugin {
    return {
        id: 'editor-project-status',
        version: '0.1.0',
        requires: ['editorShell'],
        provides: [],
        activate(context) {
            const View = lazy(() => import('./ProjectStatus.tsx'));
            context.onDispose(context.editorShell.registerView('projectStatus', View, this.id));
        },
    };
}
