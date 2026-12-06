/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {IconEye} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {blueprintNodesKey, type BPVisibleNodeConfig} from '@datavisool/sdk/plugin/contracts/editorBlueprint';

export function createBlueprintVisibleNodePlugin(): Plugin {
    return {
        id: 'blueprint-node-visible',
        name: '蓝图显隐节点',
        description: '通过蓝图切换目标图层的显示或隐藏状态。',
        logo: {type: 'icon', name: 'IconEye'},
        category: 'editor',
        version: '0.1.0',
        requires: [blueprintNodesKey],
        provides: [],
        activate(context) {
            const unregister = context.get(blueprintNodesKey).register({
                type: 'BPVisibleNode',
                editor: {
                    name: '显示隐藏',
                    order: 4,
                    color: '#8c5f5f',
                    icon: IconEye,
                    editableTitle: true,
                    ConfigView: lazy(() => import('./VisibleNodeConfig.tsx').then(module => ({default: module.VisibleNodeConfig}))),
                },
                async loadController() {
                    const {default: Controller} = await import('./BPVisibleNodeController.ts');
                    return config => new Controller(config as BPVisibleNodeConfig | undefined);
                },
            });
            context.onDispose(unregister);
        },
    };
}
