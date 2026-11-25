/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/editorShell';
import type {} from '@datavisool/sdk/plugin/contracts/editorCommands';

/** 显示项目保存状态、预览、发布和更多操作。 */
export function createEditorProjectActionsPlugin(): Plugin {
    return {
        id: 'editor-project-actions',
        version: '0.1.0',
        requires: ['editorShell', 'editorCommands'],
        provides: [],
        activate(context) {
            const View = lazy(() => import('./ProjectHeaderActions.tsx'));
            context.onDispose(context.editorShell.registerView('projectActions', View, this.id));
        },
    };
}
