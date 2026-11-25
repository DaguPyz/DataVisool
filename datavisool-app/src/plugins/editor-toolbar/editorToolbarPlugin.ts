/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/editorShell';

/** 显示编辑器工具栏，按组排列功能插件登记的按钮。 */
export function createEditorToolbarPlugin(): Plugin {
    return {
        id: 'editor-toolbar',
        version: '0.1.0',
        requires: ['editorShell'],
        provides: [],
        activate(context) {
            const View = lazy(() => import('./WorkspaceToolbar.tsx'));
            context.onDispose(context.editorShell.registerView('toolbar', View, {
                pluginId: this.id, priority: 0, variant: 'standard',
            }));
        },
    };
}
