/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import HistoryOperator from './HistoryOperator.ts';

export function createEditorHistoryPlugin(): Plugin {
    return {
        id: 'editor-history',
        version: '0.1.0',
        requires: [],
        provides: ['editorHistory'],
        activate(context) {
            let active = true;
            let paused = false;
            const history = new HistoryOperator(() => active && !paused);
            context.provide('editorHistory', {
                register: (id, handlers) => history.register(id, handlers),
                recordChange: (id, data) => history.recordChange(id, data),
                undo: () => history.undo(),
                redo: () => history.redo(),
                reset: () => history.reset(),
            });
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
