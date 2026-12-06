/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {flushSync} from 'react-dom';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';

export function createEditorBlueprintZoomControlsPlugin(): Plugin {
    return {
        id: 'editor-blueprint-zoom-controls',
        name: '蓝图缩放',
        description: '提供蓝图画布的缩放和视图调整操作。',
        logo: {type: 'icon', name: 'IconZoomIn'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorLayoutKey],
        provides: [],
        activate(context) {
            const unregister = context.get(editorLayoutKey).registerView('blueprintZoomControls', lazy(() => import('./BPZoomControls.tsx')));
            context.onStop({withdraw: () => flushSync(unregister)});
            context.onDispose(unregister);
        },
    };
}
