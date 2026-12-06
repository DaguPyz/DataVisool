/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy} from 'react';
import {IconLinkedNodes} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {blueprintNodesKey, type BPWebSocketNodeConfig, type BlueprintNodeConfigProps} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';

export function createBlueprintWebSocketNodePlugin(): Plugin {
    return {
        id: 'blueprint-node-websocket',
        name: '蓝图WebSocket节点',
        description: '将 WebSocket 连接和消息接入蓝图流程。',
        logo: {type: 'icon', name: 'IconLinkedNodes'},
        category: 'editor',
        version: '0.1.0',
        requires: [blueprintNodesKey, globalMessageKey],
        provides: [],
        activate(context) {
            const globalMessage = context.get(globalMessageKey);
            const unregister = context.get(blueprintNodesKey).register({
                type: 'BPWebSocketNode',
                editor: {
                    name: 'WebSocket',
                    order: 5,
                    color: '#c86500',
                    icon: IconLinkedNodes,
                    editableTitle: true,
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
