/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ComponentType, ReactNode} from 'react';
import type {DesignerEditingWorkspace} from './designerRuntime.js';
import type {EditorProjectActions} from './editorProject.js';
import {createServiceKey, type ServiceType} from '../../plugin.js';

export interface EditorProjectMenuContext {
    readonly project: EditorProjectActions;
    readonly workspace?: DesignerEditingWorkspace;
}

export interface EditorProjectMenuItem {
    readonly id: string;
    readonly label: string;
    readonly order: number;
    /** Adjacent visible items in different groups are separated in the menu. */
    readonly group?: string;
    readonly icon?: ReactNode;
    isVisible?(context: EditorProjectMenuContext): boolean;
    onSelect(context: EditorProjectMenuContext): void;
}

export interface EditorProjectHeaderActionProps {
    canEdit(): boolean;
}

export interface EditorProjectHeaderAction {
    readonly id: string;
    readonly order: number;
    readonly View: ComponentType<EditorProjectHeaderActionProps>;
}

export interface EditorProjectActionsService {
    registerProjectMenuItem(item: EditorProjectMenuItem): () => void;
    registerProjectHeaderAction(action: EditorProjectHeaderAction): () => void;
}

export const editorProjectActionsKey = createServiceKey<EditorProjectActionsService>('editorProjectActions');

declare module '../../plugin.js' {
    interface PluginServices {
        editorProjectActions: ServiceType<typeof editorProjectActionsKey>;
    }
}
