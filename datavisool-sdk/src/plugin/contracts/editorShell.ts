/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ComponentType, ReactNode} from 'react';
import type {DesignerProjectSession} from './designerRuntime.js';
import type {
    EditorBlueprintActionsProps,
    EditorBlueprintLibraryProps,
    EditorBlueprintPageTabsProps,
    EditorBlueprintPageTitleProps,
    EditorBlueprintZoomProps,
} from './editorBlueprint.js';
import type {EditorCanvasService} from './editorCanvas.js';
import type {EditorLayoutApi, EditorRegionCandidate, EditorRegionName} from './editorLayout.js';
import type {EditorProjectFeature} from './editorProject.js';
import type {ShortcutActionId} from './editorShortcuts.js';

export interface EditorRegionProps {
    readonly project: DesignerProjectSession;
    readonly getCanvasInsets?: EditorLayoutApi['getCanvasInsets'];
}

export interface EditorCanvasProps extends EditorRegionProps {
    readonly overlay?: ReactNode;
}

export interface EditorCanvasContribution {
    readonly Canvas: ComponentType<EditorCanvasProps>;
    readonly history: Pick<EditorCanvasService, 'undo' | 'redo'>;
}

export interface EditorDockPanelProps {
    /** Defaults to true for hosts that mount a panel only while it is open. */
    readonly open?: boolean;
    onClose(): void;
}

export interface EditorDockPanel {
    readonly id: string;
    readonly label: string;
    readonly title?: string;
    readonly icon: ReactNode;
    /** Items with the same group stay together. The first item's order determines the group's position. */
    readonly group?: string;
    readonly order: number;
    /** Floating panels stay mounted in the editor and receive visibility changes through `open`. */
    readonly presentation?: 'docked' | 'floating';
    readonly Panel: ComponentType<EditorDockPanelProps>;
}

/** Read-only UI visibility registration; the shell coordinates narrow-screen panel exclusion. */
export interface EditorSidePanel {
    readonly id: string;
    readonly side: 'left' | 'right';
    readState(): {readonly open: boolean; readonly order: number};
    close(restoreFocus: boolean): void;
}

export interface EditorProjectContribution {
    prepare(): Promise<EditorProjectFeature>;
}

export interface EditorOverlayProps {
    onClose(): void;
    /** The project session hosting this overlay. */
    readonly project: DesignerProjectSession;
}

export interface EditorOverlayContribution {
    readonly id: string;
    /** Overlays in the same group replace one another. */
    readonly group?: string;
    readonly View: ComponentType<EditorOverlayProps>;
}

export interface EditorToolbarItem {
    readonly id: string;
    readonly group: string;
    readonly order: number;
    readonly groupClassName?: string;
    readonly dividerClassName?: string;
    readonly View: ComponentType;
}

export interface EditorProjectMenuItem {
    readonly id: string;
    readonly label: string;
    readonly order: number;
    readonly icon?: ReactNode;
    onSelect(): void;
}

export interface EditorViews extends Record<EditorRegionName, ComponentType<EditorRegionProps>> {
    readonly inspectorAction: ComponentType;
    readonly shortcuts: ComponentType;
    readonly layerSearch: ComponentType;
    readonly canvasDraft: ComponentType;
    readonly blueprintPageTitle: ComponentType<EditorBlueprintPageTitleProps>;
    readonly blueprintNodeLibrary: ComponentType<EditorBlueprintLibraryProps>;
    readonly blueprintActions: ComponentType<EditorBlueprintActionsProps>;
    readonly blueprintPageTabs: ComponentType<EditorBlueprintPageTabsProps>;
    readonly blueprintZoomControls: ComponentType<EditorBlueprintZoomProps>;
}

export interface EditorShellService {
    readDockState(): {
        readonly activePanelId: string;
        readonly open: boolean;
    };
    closeDockPanel(): void;
    consumeDockFocusRestore(): boolean;
    readDockPanels(): readonly EditorDockPanel[];
    readToolbarItems(): readonly EditorToolbarItem[];
    readProjectMenuItems(): readonly EditorProjectMenuItem[];
    readView<K extends keyof EditorViews>(slot: K): EditorViews[K] | undefined;
    registerProject(contribution: EditorProjectContribution): () => void;
    registerCanvas(contribution: EditorCanvasContribution, candidate?: string | EditorRegionCandidate): () => void;
    registerDockPanel(panel: EditorDockPanel): () => void;
    /** Register a region candidate. A bare plugin ID has priority zero. */
    registerView<K extends keyof EditorViews>(slot: K, view: EditorViews[K],
        candidate?: K extends EditorRegionName ? string | EditorRegionCandidate : never): () => void;
    registerOverlay(overlay: EditorOverlayContribution): () => void;
    openOverlay(id: string): boolean;
    closeOverlay(id: string): void;
    isOverlayOpen(id: string): boolean;
    registerToolbarItem(item: EditorToolbarItem): () => void;
    registerProjectMenuItem(item: EditorProjectMenuItem): () => void;
    openDockPanel(id: string, options?: {toggle?: boolean}): boolean;
    hasDockPanel(id: string): boolean;
    isDockPanelOpen(id: string): boolean;
    registerSidePanel(panel: EditorSidePanel): () => void;
    nextPanelOpenOrder(): number;
    registerShortcutHints(read: (id: ShortcutActionId) => readonly string[] | undefined): () => void;
    readShortcutHint(id: ShortcutActionId): readonly string[] | undefined;
}

declare module '../../plugin.js' {
    interface PluginServices {
        editorShell: EditorShellService;
    }
}
