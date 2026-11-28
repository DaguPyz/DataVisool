/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/editorLayout';

/** 显示左侧工具菜单及其当前打开的面板。 */
export function createEditorDockPlugin(): Plugin {
    return {
        id: 'editor-dock',
        version: '0.1.0',
        requires: ['editorLayout'],
        provides: [],
        activate(context) {
            const View = lazy(() => import('./DesignerLeft.tsx'));
            context.onDispose(context.editorLayout.registerView('dock', View, this.id));
        },
    };
}
