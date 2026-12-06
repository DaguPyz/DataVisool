/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {IconBranch, IconAddChild} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {blueprintNodesKey, type BPConditionNodeConfig} from '@datavisool/sdk/plugin/contracts/editorBlueprint';

export function createBlueprintConditionNodePlugin(): Plugin {
    return {
        id: 'blueprint-node-condition',
        name: '蓝图条件节点',
        description: '按判断结果将蓝图流程分发到不同分支。',
        logo: {type: 'icon', name: 'IconBranch'},
        category: 'editor',
        version: '0.1.0',
        requires: [blueprintNodesKey],
        provides: [],
        activate(context) {
            const unregister = context.get(blueprintNodesKey).register({
                type: 'BPConditionNode',
                editor: {
                    name: '条件判断',
                    order: 2,
                    color: '#247ba6',
                    icon: IconBranch,
                    libraryIcon: IconAddChild,
                    editableTitle: true,
                    ConfigView: lazy(() => import('./ConditionNodeConfig.tsx').then(module => ({default: module.ConditionNodeConfig}))),
                },
                async loadController() {
                    const {default: Controller} = await import('./BPConditionNodeController.ts');
                    return config => new Controller(config as BPConditionNodeConfig | undefined);
                },
            });
            context.onDispose(unregister);
        },
    };
}
