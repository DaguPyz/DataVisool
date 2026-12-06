/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconGlobe} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {blueprintNodesKey} from '@datavisool/sdk/plugin/contracts/editorBlueprint';

export function createBlueprintGlobalNodePlugin(): Plugin {
    return {
        id: 'blueprint-node-global',
        name: '蓝图全局节点',
        description: '提供在项目所有组件加载完成时触发的蓝图节点。',
        logo: {type: 'icon', name: 'IconGlobe'},
        category: 'editor',
        version: '0.1.0',
        requires: [blueprintNodesKey],
        provides: [],
        activate(context) {
            const unregister = context.get(blueprintNodesKey).register({
                type: 'BPGlobalNode',
                editor: {
                    name: '全局节点',
                    order: 1,
                    color: '#2d8e00',
                    icon: IconGlobe,
                    editableTitle: true,
                },
                async loadController() {
                    const {default: Controller} = await import('./BPGlobalNodeController.ts');
                    return config => new Controller(config);
                },
            });
            context.onDispose(unregister);
        },
    };
}
