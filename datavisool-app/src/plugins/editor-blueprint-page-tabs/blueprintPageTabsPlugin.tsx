/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {flushSync} from 'react-dom';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/editorLayout';
import type {} from '@datavisool/sdk/plugin/contracts/globalModal';

export function createEditorBlueprintPageTabsPlugin(): Plugin {
    return {
        id: 'editor-blueprint-page-tabs',
        version: '0.1.0',
        requires: ['editorLayout', 'globalModal'],
        provides: [],
        activate(context) {
            const {editorLayout, globalModal} = context;
            const View = lazy(() => import('./BPPageTabs.tsx'));
            const unregister = editorLayout.registerView('blueprintPageTabs', props => <View {...props} globalModal={globalModal}/>);
            context.onStop({withdraw: () => flushSync(unregister)});
            context.onDispose(unregister);
        },
    };
}
