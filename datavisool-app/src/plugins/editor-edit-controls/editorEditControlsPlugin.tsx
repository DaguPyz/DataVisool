/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {observer} from 'mobx-react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {editorCanvasKey} from '@datavisool/sdk/plugin/contracts/editorCanvas';

/** 提供事件、吸附、标尺和组件配置编辑入口。 */
export function createEditorEditControlsPlugin(): Plugin {
    return {
        id: 'editor-edit-controls',
        name: '编辑工具',
        description: '控制画布标尺、排版吸附和组件事件的启用状态。',
        logo: {type: 'icon', name: 'IconSliders'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorLayoutKey, editorCanvasKey],
        provides: [],
        activate(context) {
            const canvas = context.get(editorCanvasKey);
            const View = lazy(() => import('./EditControls.tsx'));
            const Region = observer(() => {
                const controls = canvas.readControls?.();
                return controls ? <View controls={controls}/> : null;
            });
            context.onDispose(context.get(editorLayoutKey).registerView('editControls', Region, this.id));
        },
    };
}
