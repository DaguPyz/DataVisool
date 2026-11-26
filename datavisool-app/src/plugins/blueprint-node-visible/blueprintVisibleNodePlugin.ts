/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {PreviewOpen} from '@icon-park/react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {BPVisibleNodeConfig} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import {EnabledConfigView} from '@/framework/blueprint/loadEnabledConfig.ts';

export function createBlueprintVisibleNodePlugin(): Plugin {
    return {
        id: 'blueprint-node-visible',
        version: '0.1.0',
        requires: ['blueprintNodes'],
        provides: [],
        activate(context) {
            const unregister = context.blueprintNodes.register({
                type: 'BPVisibleNode',
                editor: {
                    name: '显示隐藏',
                    order: 4,
                    color: '#8c5f5f',
                    icon: PreviewOpen,
                    editableTitle: true,
                    BasicConfigView: EnabledConfigView,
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
