/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {observer} from 'mobx-react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {editorCanvasKey} from '@datavisool/sdk/plugin/contracts/editorCanvas';

/** 提供画布缩放、适配和重置操作。 */
export function createEditorZoomControlsPlugin(): Plugin {
    return {
        id: 'editor-zoom-controls',
        name: '画布缩放',
        description: '提供画布缩放比例输入、适配画板和重置视图等操作。',
        logo: {type: 'icon', name: 'IconZoomIn'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorLayoutKey, editorCanvasKey],
        provides: [],
        activate(context) {
            const canvas = context.get(editorCanvasKey);
            const View = lazy(() => import('./WorkspaceZoomControls.tsx'));
            const Region = observer(() => {
                const controls = canvas.readControls?.();
                return controls ? <View controls={controls}/> : null;
            });
            context.onDispose(context.get(editorLayoutKey).registerView('zoomControls', Region, this.id));
        },
    };
}
