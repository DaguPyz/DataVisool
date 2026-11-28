/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {IconBranch, IconAddChild} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {BPConditionNodeConfig} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import {EnabledConfigView} from '@/framework/blueprint/loadEnabledConfig.ts';

export function createBlueprintConditionNodePlugin(): Plugin {
    return {
        id: 'blueprint-node-condition',
        version: '0.1.0',
        requires: ['blueprintNodes'],
        provides: [],
        activate(context) {
            const unregister = context.blueprintNodes.register({
                type: 'BPConditionNode',
                editor: {
                    name: '条件判断',
                    order: 2,
                    color: '#247ba6',
                    icon: IconBranch,
                    libraryIcon: IconAddChild,
                    editableTitle: true,
                    BasicConfigView: EnabledConfigView,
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
