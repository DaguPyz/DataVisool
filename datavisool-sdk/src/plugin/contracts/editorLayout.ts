/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createContext, useContext, type ComponentType, type ReactElement} from 'react';

export const editorLayoutInterfaceVersion = 2;

export interface EditorLayoutProps {
    readonly project: {
        readonly name?: string;
        getProjectId(): string | undefined;
    };
}

const editorRegionNames = ['canvas', 'projectIdentity', 'toolbar', 'projectActions', 'dock',
    'inspector', 'editControls', 'zoomControls', 'projectStatus'] as const;
export type EditorRegionName = typeof editorRegionNames[number];
const regionNames: ReadonlySet<string> = new Set(editorRegionNames);

export function isEditorRegionName(name: string): name is EditorRegionName {
    return regionNames.has(name);
}

export interface EditorRegionCandidate {
    readonly pluginId: string;
    readonly priority: number;
    readonly variant?: string;
}

/** Compute a candidate's priority in this layout. Equal priorities are ordered by plugin ID. */
export type EditorRegionRule = (candidate: EditorRegionCandidate) => number;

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
    /** Regions without a rule use the candidates' declared priorities. The highest available priority wins. */
    readonly regionRules?: Readonly<Partial<Record<EditorRegionName, EditorRegionRule>>>;
    readonly View: ComponentType<EditorLayoutProps>;
    /** Space covered by floating controls, in CSS pixels from each edge of the canvas viewport. */
    readonly getCanvasInsets?: (viewport: HTMLElement) => {left?: number; top?: number; right?: number; bottom?: number};
}

declare module './layout.js' {
    interface LayoutScenes {
        editor: EditorLayoutApi;
    }
}
