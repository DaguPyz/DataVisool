/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';

/** 显示左侧工具菜单及其当前打开的面板。 */
export function createEditorDockPlugin(): Plugin {
    return {
        id: 'editor-dock',
        name: '底部工具栏',
        description: '在编辑器底部提供组件库、资源库等面板的切换入口。',
        logo: {type: 'icon', name: 'IconAlignBottom'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorLayoutKey],
        provides: [],
        activate(context) {
            const View = lazy(() => import('./DesignerLeft.tsx'));
            context.onDispose(context.get(editorLayoutKey).registerView('dock', View, this.id));
        },
    };
}
