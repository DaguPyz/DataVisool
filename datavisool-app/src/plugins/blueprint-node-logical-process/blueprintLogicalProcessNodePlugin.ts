/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {IconLoop, IconWorkflow} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {BPLogicalProcessNodeConfig} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import {EnabledConfigView} from '@/framework/blueprint/loadEnabledConfig.ts';

export function createBlueprintLogicalProcessNodePlugin(): Plugin {
    return {
        id: 'blueprint-node-logical-process',
        version: '0.1.0',
        requires: ['blueprintNodes'],
        provides: [],
        activate(context) {
            const unregister = context.blueprintNodes.register({
                type: 'BPLogicalProcessNode',
                editor: {
                    name: '逻辑处理',
                    order: 3,
                    color: '#a62469',
                    icon: IconLoop,
                    libraryIcon: IconWorkflow,
                    editableTitle: true,
                    BasicConfigView: EnabledConfigView,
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
