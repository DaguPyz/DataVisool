/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy} from 'react';
import {ConnectionPointTwo} from '@icon-park/react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {BPMqttNodeConfig, BlueprintNodeConfigProps} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import type {} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {EnabledConfigView} from '@/framework/blueprint/loadEnabledConfig.ts';

export function createBlueprintMqttNodePlugin(): Plugin {
    return {
        id: 'blueprint-node-mqtt',
        version: '0.1.0',
        requires: ['blueprintNodes', 'globalMessage'],
        provides: [],
        activate(context) {
            const {globalMessage} = context;
            const unregister = context.blueprintNodes.register({
                type: 'BPMqttNode',
                editor: {
                    name: 'MQTT',
                    order: 6,
                    color: '#ec00ff',
                    icon: ConnectionPointTwo,
                    editableTitle: true,
                    BasicConfigView: EnabledConfigView,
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
