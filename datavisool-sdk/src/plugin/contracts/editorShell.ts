/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {EditorProjectFeature} from './editorProject.js';
import {createServiceKey, type ServiceType} from '../../plugin.js';

/** @deprecated Import canvas view types from the editorCanvas contract. */
export type {EditorCanvasProps, EditorCanvasContribution} from './editorCanvas.js';
/** @deprecated Import editor UI types from the editorLayout contract. */
export type {
    EditorDockPanel, EditorDockPanelProps, EditorOverlayContribution, EditorOverlayProps, EditorRegionProps,
    EditorShortcutViewProps, EditorSidePanel, EditorToolbarItem, EditorViews,
} from './editorLayout.js';

export interface EditorProjectContribution {
    prepare(): Promise<EditorProjectFeature>;
}

/** Connects the project operations to the editor route. */
export interface EditorShellService {
    registerProject(contribution: EditorProjectContribution): () => void;
}

export const editorShellKey = createServiceKey<EditorShellService>('editorShell');

declare module '../../plugin.js' {
    interface PluginServices {
        editorShell: ServiceType<typeof editorShellKey>;
    }
}
