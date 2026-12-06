/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy} from 'react';
import {IconNetwork} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {blueprintNodesKey, type BPMqttNodeConfig, type BlueprintNodeConfigProps} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';

export function createBlueprintMqttNodePlugin(): Plugin {
    return {
        id: 'blueprint-node-mqtt',
        name: '蓝图MQTT节点',
        description: '将 MQTT 连接和主题消息接入蓝图流程。',
        logo: {type: 'icon', name: 'IconNetwork'},
        category: 'editor',
        version: '0.1.0',
        requires: [blueprintNodesKey, globalMessageKey],
        provides: [],
        activate(context) {
            const globalMessage = context.get(globalMessageKey);
            const unregister = context.get(blueprintNodesKey).register({
                type: 'BPMqttNode',
                editor: {
                    name: 'MQTT',
                    order: 6,
                    color: '#ec00ff',
                    icon: IconNetwork,
                    editableTitle: true,
                    ConfigView: lazy(async () => {
                        const {MqttNodeConfig} = await import('./MqttNodeConfig.tsx');
                        return {
                            default: (props: BlueprintNodeConfigProps) => createElement(MqttNodeConfig, {...props, globalMessage}),
                        };
                    }),
                },
                async loadController() {
                    const {default: Controller} = await import('./BPMqttNodeController.ts');
                    return config => new Controller(config as BPMqttNodeConfig | undefined);
                },
            });
            context.onDispose(unregister);
        },
    };
}
