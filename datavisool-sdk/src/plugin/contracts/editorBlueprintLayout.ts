/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ComponentType, ReactNode} from 'react';
import type {} from './layout.js';
import {createServiceKey, type ServiceType} from '../../plugin.js';

export const blueprintLayoutInterfaceVersion = 1;

export interface EditorBlueprintHeaderLayoutProps {
    readonly configVisible: boolean;
    onToggleConfig(): void;
}

export interface EditorBlueprintLibraryLayoutProps {
    readonly open: boolean;
    readonly visible: boolean;
    readonly dragging: boolean;
    onOpen(): void;
    onClose(): void;
    onDragChange(active: boolean): void;
}

export interface EditorBlueprintConfigLayoutProps {
    readonly visible: boolean;
    onClose(): void;
}

/** The blueprint supplies its views. The layout controls their placement and visibility. */
export interface EditorBlueprintLayoutProps {
    renderCanvas(onOpenConfig: () => void): ReactNode;
    renderHeader(props: EditorBlueprintHeaderLayoutProps): ReactNode;
    renderNodeLibrary(props: EditorBlueprintLibraryLayoutProps): ReactNode;
    renderNodeConfig(props: EditorBlueprintConfigLayoutProps): ReactNode;
    readonly footer: ReactNode;
    onModalOpen(): void;
}

export interface EditorBlueprintLayoutService {
    readonly View: ComponentType<EditorBlueprintLayoutProps & {readonly projectId?: string}>;
}

export interface BlueprintLayoutApi {
    readonly layoutId: string;
    readonly View: ComponentType<EditorBlueprintLayoutProps>;
}

declare module './layout.js' {
    interface LayoutScenes {
        blueprint: BlueprintLayoutApi;
    }
}

export const editorBlueprintLayoutKey = createServiceKey<EditorBlueprintLayoutService>('editorBlueprintLayout');

declare module '../../plugin.js' {
    interface PluginServices {
        editorBlueprintLayout: ServiceType<typeof editorBlueprintLayoutKey>;
    }
}
