/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createContext, useContext, type ComponentType, type ReactElement} from 'react';

export const editorLayoutInterfaceVersion = 2;

export interface EditorLayoutProps {
    readonly project: {
        readonly name?: string;
        getProjectId(): string | undefined;
    };
}

export type EditorRegionName = 'canvas' | 'projectIdentity' | 'toolbar' | 'projectActions' | 'dock'
    | 'inspector' | 'editControls' | 'zoomControls' | 'projectStatus';

/** The editor entry connects named regions to the active plugins for this project. */
export const EditorRegionsContext = createContext<((name: EditorRegionName) => ReactElement | null) | undefined>(undefined);

/** A layout chooses its own regions and their positions. Unregistered regions render nothing. */
export function EditorRegion({name}: {readonly name: EditorRegionName}) {
    const render = useContext(EditorRegionsContext);
    if (!render) throw new Error('An editor region requires an open editor project.');
    return render(name);
}

export interface EditorLayoutApi {
    readonly layoutId: string;
    readonly View: ComponentType<EditorLayoutProps>;
    /** Space covered by floating controls, in CSS pixels from each edge of the canvas viewport. */
    readonly getCanvasInsets?: (viewport: HTMLElement) => {left?: number; top?: number; right?: number; bottom?: number};
}

declare module './layout.js' {
    interface LayoutScenes {
        editor: EditorLayoutApi;
    }
}
