/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy} from 'react';
import {IconLinkedNodes} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {BPWebSocketNodeConfig, BlueprintNodeConfigProps} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import type {} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {EnabledConfigView} from '@/framework/blueprint/loadEnabledConfig.ts';

export function createBlueprintWebSocketNodePlugin(): Plugin {
    return {
        id: 'blueprint-node-websocket',
        version: '0.1.0',
        requires: ['blueprintNodes', 'globalMessage'],
        provides: [],
        activate(context) {
            const {globalMessage} = context;
            const unregister = context.blueprintNodes.register({
                type: 'BPWebSocketNode',
                editor: {
                    name: 'WebSocket',
                    order: 5,
                    color: '#c86500',
                    icon: IconLinkedNodes,
                    editableTitle: true,
                    BasicConfigView: EnabledConfigView,
                    ConfigView: lazy(async () => {
                        const {WebSocketNodeConfig} = await import('./WebSocketNodeConfig.tsx');
                        return {
                            default: (props: BlueprintNodeConfigProps) => createElement(WebSocketNodeConfig, {...props, globalMessage}),
                        };
                    }),
                },
                async loadController() {
                    const {default: Controller} = await import('./BPWebSocketNodeController.ts');
                    return config => new Controller(config as BPWebSocketNodeConfig | undefined);
                },
            });
            context.onDispose(unregister);
        },
    };
}
