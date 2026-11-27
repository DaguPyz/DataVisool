/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ReactNode} from 'react';

export interface EditorProjectMenuItem {
    readonly id: string;
    readonly label: string;
    readonly order: number;
    readonly icon?: ReactNode;
    onSelect(): void;
}

export interface EditorProjectActionsService {
    registerProjectMenuItem(item: EditorProjectMenuItem): () => void;
}

declare module '../../plugin.js' {
    interface PluginServices {
        editorProjectActions: EditorProjectActionsService;
    }
}
