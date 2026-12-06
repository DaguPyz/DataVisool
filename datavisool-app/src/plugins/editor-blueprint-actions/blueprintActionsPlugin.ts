/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {flushSync} from 'react-dom';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';

export function createEditorBlueprintActionsPlugin(): Plugin {
    return {
        id: 'editor-blueprint-actions',
        name: '蓝图操作',
        description: '在蓝图工具栏提供当前蓝图的操作入口。',
        logo: {type: 'icon', name: 'IconToolbox'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorLayoutKey],
        provides: [],
        activate(context) {
            const unregister = context.get(editorLayoutKey).registerView('blueprintActions', lazy(() => import('./BPActions.tsx')));
            context.onStop({withdraw: () => flushSync(unregister)});
            context.onDispose(unregister);
        },
    };
}
