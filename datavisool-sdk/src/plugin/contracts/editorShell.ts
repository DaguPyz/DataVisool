/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ComponentType} from 'react';
import type {DesignerProjectSession} from './designerRuntime.js';
import type {EditorProjectFeature} from './editorProject.js';
import {createServiceKey, type ServiceType} from '../../plugin.js';

/** @deprecated Import canvas view types from the editorCanvas contract. */
export type {EditorCanvasProps, EditorCanvasContribution} from './editorCanvas.js';
/** @deprecated Import editor UI types from the editorLayout contract. */
export type {
    EditorDockPanel, EditorDockPanelProps, EditorRegionProps,
    EditorShortcutViewProps, EditorSidePanel, EditorToolbarItem, EditorViews,
} from './editorLayout.js';

export interface EditorProjectContribution {
    prepare(): Promise<EditorProjectFeature>;
}

export interface EditorProjectViewProps {
    readonly project: DesignerProjectSession;
}

export interface EditorProjectViewContribution {
    readonly id: string;
    readonly View: ComponentType<EditorProjectViewProps>;
}

/** Connects project operations and contributed views to the editor route. */
export interface EditorShellService {
    registerProject(contribution: EditorProjectContribution): () => void;
    /** Mounts the view in the loaded project's context for the lifetime of the registration. */
    registerProjectView(contribution: EditorProjectViewContribution): () => void;
}

export const editorShellKey = createServiceKey<EditorShellService>('editorShell');

declare module '../../plugin.js' {
    interface PluginServices {
        editorShell: ServiceType<typeof editorShellKey>;
    }
}
