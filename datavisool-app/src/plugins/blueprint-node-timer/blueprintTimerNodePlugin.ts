/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {IconStopwatch} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {blueprintNodesKey, type BPTimerNodeConfig} from '@datavisool/sdk/plugin/contracts/editorBlueprint';

export function createBlueprintTimerNodePlugin(): Plugin {
    return {
        id: 'blueprint-node-timer',
        name: '蓝图定时器节点',
        description: '在蓝图中按设定时间触发后续流程。',
        logo: {type: 'icon', name: 'IconStopwatch'},
        category: 'editor',
        version: '0.1.0',
        requires: [blueprintNodesKey],
        provides: [],
        activate(context) {
            const unregister = context.get(blueprintNodesKey).register({
                type: 'BPTimerNode',
                editor: {
                    name: '定时器',
                    order: 7,
                    color: '#302788',
                    icon: IconStopwatch,
                    editableTitle: true,
                    ConfigView: lazy(() => import('./TimerNodeConfig.tsx').then(module => ({default: module.TimerNodeConfig}))),
                },
                async loadController() {
                    const {default: Controller} = await import('./BPTimerNodeController.ts');
                    return config => new Controller(config as BPTimerNodeConfig | undefined);
                },
            });
            context.onDispose(unregister);
        },
    };
}
