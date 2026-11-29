/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {blueprintLayoutInterfaceVersion} from '@datavisool/sdk/plugin/contracts/editorBlueprintLayout';
import {SceneLayout} from '@/shared/components/SceneLayout.tsx';

const layoutId = 'blueprint.workspace';

export function createEditorBlueprintLayoutPlugin(): Plugin {
    return {
        id: 'editor-blueprint-layout',
        version: '0.1.0',
        requires: ['layout'],
        provides: ['editorBlueprintLayout'],
        activate(context) {
            const {layout} = context;
            const Workspace = lazy(() => import('./BPWorkspaceLayout.tsx'));
            context.onDispose(layout.registerFallback({
                sceneId: 'blueprint', layoutId, pluginId: this.id, interfaceVersion: blueprintLayoutInterfaceVersion,
                priority: 0, create: () => ({api: {layoutId, View: Workspace}}),
            }).dispose);
            context.provide('editorBlueprintLayout', {
                View: ({projectId, ...props}) => createElement(SceneLayout<'blueprint'>, {
                    service: layout, sceneId: 'blueprint', projectId,
                    children: ({View}) => createElement(View, props),
                }),
            });
        },
    };
}
