/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';

/** 在编辑器布局中登记标准工具栏视图。 */
export function createEditorToolbarPlugin(): Plugin {
    return {
        id: 'editor-toolbar',
        name: '编辑器工具栏',
        description: '在编辑器顶部组织并显示各功能提供的工具栏入口。',
        logo: {type: 'icon', name: 'IconControls'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorLayoutKey],
        provides: [],
        activate(context) {
            const editorLayout = context.get(editorLayoutKey);
            const View = lazy(() => import('./WorkspaceToolbar.tsx'));
            context.onDispose(editorLayout.registerView('toolbar', View, {
                pluginId: this.id, priority: 0, variant: 'standard',
            }));
        },
    };
}
