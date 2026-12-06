/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorBlueprintLayoutKey, blueprintLayoutInterfaceVersion} from '@datavisool/sdk/plugin/contracts/editorBlueprintLayout';
import {SceneLayout} from '@/shared/components/SceneLayout.tsx';
import {layoutKey} from '@datavisool/sdk/plugin/contracts/layout';

const layoutId = 'blueprint.workspace';

export function createEditorBlueprintLayoutPlugin(): Plugin {
    return {
        id: 'editor-blueprint-layout',
        name: '蓝图布局',
        description: '组织蓝图工作区的节点画布、工具栏和各编辑区域。',
        logo: {type: 'icon', name: 'IconPanels'},
        category: 'editor',
        version: '0.1.0',
        requires: [layoutKey],
        provides: [editorBlueprintLayoutKey],
        activate(context) {
            const layout = context.get(layoutKey);
            const Workspace = lazy(() => import('./BPWorkspaceLayout.tsx'));
            context.onDispose(layout.registerFallback({
                sceneId: 'blueprint', layoutId, pluginId: this.id, interfaceVersion: blueprintLayoutInterfaceVersion,
                priority: 0, create: () => ({api: {layoutId, View: Workspace}}),
            }).dispose);
            context.provide(editorBlueprintLayoutKey, {
                View: ({projectId, ...props}) => createElement(SceneLayout<'blueprint'>, {
                    service: layout, sceneId: 'blueprint', projectId,
                    children: ({View}) => createElement(View, props),
                }),
            });
        },
    };
}
