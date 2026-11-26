/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/editorBlueprintLayout';

export function createEditorBlueprintLayoutPlugin(): Plugin {
    return {
        id: 'editor-blueprint-layout',
        version: '0.1.0',
        requires: [],
        provides: ['editorBlueprintLayout'],
        activate(context) {
            context.provide('editorBlueprintLayout', {
                View: lazy(() => import('./BPWorkspaceLayout.tsx')),
            });
        },
    };
}
