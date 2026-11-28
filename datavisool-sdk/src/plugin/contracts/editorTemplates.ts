/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createEventKey} from '../../plugin.js';
import type {EditorSelectionTemplateSnapshot} from './editorCanvas.js';

export interface EditorTemplatesService {
    saveSelectionAsTemplate(snapshot: EditorSelectionTemplateSnapshot): Promise<void>;
}

/** Emitted after a template was created successfully and its library can refresh. */
export const editorTemplateCreatedKey = createEventKey<void>('app/editor/template-created');

declare module '../../plugin.js' {
    interface PluginServices {
        editorTemplates: EditorTemplatesService;
    }
}
