/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {IconStopwatch} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {BPTimerNodeConfig} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import {EnabledConfigView} from '@/framework/blueprint/loadEnabledConfig.ts';

export function createBlueprintTimerNodePlugin(): Plugin {
    return {
        id: 'blueprint-node-timer',
        version: '0.1.0',
        requires: ['blueprintNodes'],
        provides: [],
        activate(context) {
            const unregister = context.blueprintNodes.register({
                type: 'BPTimerNode',
                editor: {
                    name: '定时器',
                    order: 7,
                    color: '#302788',
                    icon: IconStopwatch,
                    editableTitle: true,
                    BasicConfigView: EnabledConfigView,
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
