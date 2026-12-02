/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';

/** 显示编辑器工具栏，按组排列功能插件登记的按钮。 */
export function createEditorToolbarPlugin(): Plugin {
    return {
        id: 'editor-toolbar',
        version: '0.1.0',
        requires: [editorLayoutKey],
        provides: [],
        activate(context) {
            const View = lazy(() => import('./WorkspaceToolbar.tsx'));
            context.onDispose(context.get(editorLayoutKey).registerView('toolbar', View, {
                pluginId: this.id, priority: 0, variant: 'standard',
            }));
        },
    };
}
