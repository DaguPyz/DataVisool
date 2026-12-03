/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ReactNode} from 'react';
import {createServiceKey, type ServiceType} from '../../plugin.js';
import type {EditorToolbarItem} from './editorLayout.js';
import type {EditorProjectActions} from './editorProject.js';
import type {ShortcutActionId} from './editorShortcuts.js';

export interface EditorToolbarButtonContext {
    readonly project?: EditorProjectActions;
}

export interface EditorToolbarButton extends Pick<EditorToolbarItem, 'id' | 'group' | 'order' | 'position'> {
    readonly label: string;
    readonly icon: ReactNode;
    readonly title?: string;
    /** The title can include a {shortcut} placeholder for the current binding. */
    readonly shortcut?: ShortcutActionId;
    isVisible?(): boolean;
    isDisabled?(context: EditorToolbarButtonContext): boolean;
    isPressed?(): boolean;
    onClick(context: EditorToolbarButtonContext): void;
}

export interface EditorToolbarService {
    /** The contributing plugin disposes its button when it is stopped. */
    registerButton(button: EditorToolbarButton): () => void;
}

export const editorToolbarKey = createServiceKey<EditorToolbarService>('editorToolbar');

declare module '../../plugin.js' {
    interface PluginServices {
        editorToolbar: ServiceType<typeof editorToolbarKey>;
    }
}
