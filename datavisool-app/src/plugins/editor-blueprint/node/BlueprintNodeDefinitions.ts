/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ComponentType} from 'react';
import {IconBraces, IconNode} from '@datavisool/icons';

export interface BlueprintNodePresentation {
    readonly color: string;
    readonly icon: ComponentType<{size?: number}>;
    readonly editableTitle?: boolean;
}

/** Built-in nodes supplied by the scene rather than by a function node plugin. */
export const builtInNodePresentations: Readonly<Record<string, BlueprintNodePresentation>> = {
    BPGlobalVariableNode: {color: '#ff8200', icon: IconBraces},
    BPLayerNode: {color: '#247057', icon: IconNode},
};
