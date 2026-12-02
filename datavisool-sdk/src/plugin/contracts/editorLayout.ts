/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createContext, useContext, type ComponentType, type ReactElement, type ReactNode} from 'react';
import type {DesignerProjectSession} from './designerRuntime.js';
import type {
    EditorBlueprintActionsProps,
    EditorBlueprintLibraryProps,
    EditorBlueprintPageTabsProps,
    EditorBlueprintPageTitleProps,
    EditorBlueprintZoomProps,
} from './editorBlueprint.js';
import type {ShortcutActionId} from './editorShortcuts.js';
import type {LayoutCandidate, Registration} from './layout.js';
import {createServiceKey, type ServiceType} from '../../plugin.js';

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

/** The editor layout host renders the registered view for each named region. */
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

export interface EditorRegionProps {
    readonly project: DesignerProjectSession;
    readonly getCanvasInsets?: EditorLayoutApi['getCanvasInsets'];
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

/** Read-only UI visibility registration; the layout coordinates narrow-screen panel exclusion. */
export interface EditorSidePanel {
    readonly id: string;
    readonly side: 'left' | 'right';
    readState(): {readonly open: boolean; readonly order: number};
    close(restoreFocus: boolean): void;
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

export interface EditorShortcutViewProps {
    saveThrottled(): void;
}

export interface EditorViews extends Record<EditorRegionName, ComponentType<EditorRegionProps>> {
    readonly inspectorAction: ComponentType;
    readonly shortcuts: ComponentType<EditorShortcutViewProps>;
    readonly layerSearch: ComponentType;
    readonly canvasDraft: ComponentType;
    readonly blueprintPageTitle: ComponentType<EditorBlueprintPageTitleProps>;
    readonly blueprintNodeLibrary: ComponentType<EditorBlueprintLibraryProps>;
    readonly blueprintActions: ComponentType<EditorBlueprintActionsProps>;
    readonly blueprintPageTabs: ComponentType<EditorBlueprintPageTabsProps>;
    readonly blueprintZoomControls: ComponentType<EditorBlueprintZoomProps>;
}

export interface EditorLayoutHostProps {
    readonly project: DesignerProjectSession;
    /** A page that has already opened its layout passes the selected implementation here. */
    readonly implementation?: EditorLayoutApi;
    saveThrottled(): void;
}

/** Shared registration for editor UI and the view that mounts the selected layout. */
export interface EditorLayoutService {
    readonly View: ComponentType<EditorLayoutHostProps>;
    registerLayout(candidate: Omit<LayoutCandidate<'editor'>, 'sceneId'>): Registration;
    /** Register the editor fallback declared at application startup. */
    registerFallback(candidate: Omit<LayoutCandidate<'editor'>, 'sceneId'>): Registration;
    closeOverlays(): void;
    readDockState(): {
        readonly activePanelId: string;
        readonly open: boolean;
    };
    closeDockPanel(): void;
    consumeDockFocusRestore(): boolean;
    readDockPanels(): readonly EditorDockPanel[];
    readToolbarItems(): readonly EditorToolbarItem[];
    /** Read a slot for this layout instance. Without an instance, use the current editor when one is open. */
    readView<K extends keyof EditorViews>(slot: K, implementation?: EditorLayoutApi): EditorViews[K] | undefined;
    registerDockPanel(panel: EditorDockPanel): () => void;
    /** Register a region candidate. A bare plugin ID has priority zero. */
    registerView<K extends keyof EditorViews>(slot: K, view: EditorViews[K],
        candidate?: K extends EditorRegionName ? string | EditorRegionCandidate : never): () => void;
    registerOverlay(overlay: EditorOverlayContribution): () => void;
    openOverlay(id: string): boolean;
    closeOverlay(id: string): void;
    isOverlayOpen(id: string): boolean;
    registerToolbarItem(item: EditorToolbarItem): () => void;
    openDockPanel(id: string, options?: {toggle?: boolean}): boolean;
    hasDockPanel(id: string): boolean;
    isDockPanelOpen(id: string): boolean;
    registerSidePanel(panel: EditorSidePanel): () => void;
    nextPanelOpenOrder(): number;
    registerShortcutHints(read: (id: ShortcutActionId) => readonly string[] | undefined): () => void;
    readShortcutHint(id: ShortcutActionId): readonly string[] | undefined;
}

export const editorLayoutKey = createServiceKey<EditorLayoutService>('editorLayout');

declare module '../../plugin.js' {
    interface PluginServices {
        editorLayout: ServiceType<typeof editorLayoutKey>;
    }
}
