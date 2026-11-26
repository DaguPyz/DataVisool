/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {PluginContext} from '@datavisool/sdk/plugin';
import type {EditorHistoryService} from '@datavisool/sdk/plugin/contracts/editorHistory';
import type {DesignerEditingScene} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {registerSceneHistory} from '@/plugins/editor-canvas/history/sceneHistory.ts';
import {createEditorHistoryPlugin} from '@/plugins/editor-history/editorHistoryPlugin.ts';

export function createEditorHistoryFixture(): EditorHistoryService {
    let history: EditorHistoryService | undefined;
    createEditorHistoryPlugin().activate({
        provide: (_: string, service: EditorHistoryService) => { history = service; },
        onStop: () => undefined,
        onDispose: () => undefined,
    } as unknown as PluginContext);
    if (!history) throw new Error('Editor history service was not provided.');
    return history;
}

export function createSceneHistoryFixture(readScene: () => DesignerEditingScene | undefined): EditorHistoryService {
    const history = createEditorHistoryFixture();
    registerSceneHistory(history, readScene);
    return history;
}
