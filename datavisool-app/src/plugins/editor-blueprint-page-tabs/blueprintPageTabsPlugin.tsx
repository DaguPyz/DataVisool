/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {flushSync} from 'react-dom';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {globalModalKey} from '@datavisool/sdk/plugin/contracts/globalModal';

export function createEditorBlueprintPageTabsPlugin(): Plugin {
    return {
        id: 'editor-blueprint-page-tabs',
        name: '蓝图页签',
        description: '用页签在多个蓝图页面之间切换。',
        logo: {type: 'icon', name: 'IconTabs'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorLayoutKey, globalModalKey],
        provides: [],
        activate(context) {
            const editorLayout = context.get(editorLayoutKey);
            const globalModal = context.get(globalModalKey);
            const View = lazy(() => import('./BPPageTabs.tsx'));
            const unregister = editorLayout.registerView('blueprintPageTabs', props => <View {...props} globalModal={globalModal}/>);
            context.onStop({withdraw: () => flushSync(unregister)});
            context.onDispose(unregister);
        },
    };
}
