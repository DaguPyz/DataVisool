/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import HistoryOperator from './HistoryOperator.ts';
import {editorHistoryKey} from '@datavisool/sdk/plugin/contracts/editorHistory';

export function createEditorHistoryPlugin(): Plugin {
    return {
        id: 'editor-history',
        name: '编辑历史',
        description: '记录编辑操作并提供撤销和重做。',
        logo: {type: 'icon', name: 'IconHistory'},
        category: 'editor',
        version: '0.1.0',
        requires: [],
        provides: [editorHistoryKey],
        activate(context) {
            let active = true;
            let paused = false;
            const history = new HistoryOperator(() => active && !paused);
            context.provide(editorHistoryKey, {
                register: (id, handlers) => history.register(id, handlers),
                recordChange: (id, data) => history.recordChange(id, data),
                undo: () => history.undo(),
                redo: () => history.redo(),
                reset: () => history.reset(),
            }, {register: 'cleanup'});
            context.onStop({
                pause() { paused = true; },
                cancel() { paused = false; },
            });
            context.onDispose(() => {
                active = false;
                history.dispose();
            });
        },
    };
}
