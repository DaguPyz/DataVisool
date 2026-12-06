/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {flushSync} from 'react-dom';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';

export function createEditorBlueprintNodeLibraryPlugin(): Plugin {
    return {
        id: 'editor-blueprint-node-library',
        name: '蓝图节点库',
        description: '在蓝图编辑器中列出可添加的节点。',
        logo: {type: 'icon', name: 'IconNode'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorLayoutKey],
        provides: [],
        activate(context) {
            const unregister = context.get(editorLayoutKey).registerView('blueprintNodeLibrary', lazy(() => import('./BPLeft.tsx')));
            context.onStop({withdraw: () => flushSync(unregister)});
            context.onDispose(unregister);
        },
    };
}
