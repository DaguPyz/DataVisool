/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {IconLoop, IconWorkflow} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {blueprintNodesKey, type BPLogicalProcessNodeConfig} from '@datavisool/sdk/plugin/contracts/editorBlueprint';

export function createBlueprintLogicalProcessNodePlugin(): Plugin {
    return {
        id: 'blueprint-node-logical-process',
        name: '蓝图逻辑处理节点',
        description: '在蓝图中执行自定义处理逻辑，并将结果传给后续节点。',
        logo: {type: 'icon', name: 'IconWorkflow'},
        category: 'editor',
        version: '0.1.0',
        requires: [blueprintNodesKey],
        provides: [],
        activate(context) {
            const unregister = context.get(blueprintNodesKey).register({
                type: 'BPLogicalProcessNode',
                editor: {
                    name: '逻辑处理',
                    order: 3,
                    color: '#a62469',
                    icon: IconLoop,
                    libraryIcon: IconWorkflow,
                    editableTitle: true,
                    ConfigView: lazy(() => import('./LogicalProcessNodeConfig.tsx').then(module => ({default: module.LogicalProcessNodeConfig}))),
                },
                async loadController() {
                    const {default: Controller} = await import('./BPLogicalProcessNodeController.ts');
                    return config => new Controller(config as BPLogicalProcessNodeConfig | undefined);
                },
            });
            context.onDispose(unregister);
        },
    };
}
