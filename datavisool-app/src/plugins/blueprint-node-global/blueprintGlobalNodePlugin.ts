/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconGlobe} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import {EnabledConfigView} from '@/framework/blueprint/loadEnabledConfig.ts';

export function createBlueprintGlobalNodePlugin(): Plugin {
    return {
        id: 'blueprint-node-global',
        version: '0.1.0',
        requires: ['blueprintNodes'],
        provides: [],
        activate(context) {
            const unregister = context.blueprintNodes.register({
                type: 'BPGlobalNode',
                editor: {
                    name: '全局节点',
                    order: 1,
                    color: '#2d8e00',
                    icon: IconGlobe,
                    editableTitle: true,
                    BasicConfigView: EnabledConfigView,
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
