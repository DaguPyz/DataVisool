/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {flushSync} from 'react-dom';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';

export function createEditorBlueprintPageTitlePlugin(): Plugin {
    return {
        id: 'editor-blueprint-page-title',
        name: '蓝图页面标题',
        description: '在蓝图编辑器顶部显示当前页面的名称。',
        logo: {type: 'icon', name: 'IconText'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorLayoutKey],
        provides: [],
        activate(context) {
            const unregister = context.get(editorLayoutKey).registerView('blueprintPageTitle', lazy(() => import('./BPPageTitle.tsx')));
            context.onStop({withdraw: () => flushSync(unregister)});
            context.onDispose(unregister);
        },
    };
}
