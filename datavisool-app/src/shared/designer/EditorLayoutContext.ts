/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createContext, useContext} from 'react';
import type {EditorLayoutService} from '@datavisool/sdk/plugin/contracts/editorLayout';

export const EditorLayoutContext = createContext<EditorLayoutService | undefined>(undefined);

export function useEditorLayout() {
    const layout = useContext(EditorLayoutContext);
    if (!layout) throw new Error('Editor layout is missing.');
    return layout;
}
