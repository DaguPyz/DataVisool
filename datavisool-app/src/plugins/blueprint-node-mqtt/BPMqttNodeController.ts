/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {AbstractBPNodeController} from '@datavisool/sdk/core';
import type {BPMqttNodeConfig, BlueprintNodeExecutionContext} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import {ObjectUtil} from '@datavisool/sdk';
import {AnchorPointType, type NodeInfoType} from '@datavisool/sdk/types';
import mqtt, {type IClientOptions, type MqttClient} from 'mqtt';
import DataUtil from '@/util/DataUtil.ts';
import {parseMqttTopics} from '@/util/MqttTopics.ts';


export default class BPMqttNodeController extends AbstractBPNodeController<BPMqttNodeConfig> {

    private mqttClient: MqttClient | null = null;
    private subscription?: {context: BlueprintNodeExecutionContext; filter?: string};
    private disposed = false;

    private connect(url: string, options: IClientOptions, context: BlueprintNodeExecutionContext, params: unknown): MqttClient {
        const client = mqtt.connect(url, options);
        this.mqttClient = client;
        let connected = false;
        client.on('connect', () => {
            if (this.mqttClient !== client) return;
            connected = true;
            if (context.isActive()) context.emit('connect', params);
        });
        client.on('close', () => {
            if (this.mqttClient !== client || !connected) return;
            connected = false;
            if (context.isActive()) context.emit('close', params);
        });
        client.on('message', async (topic, message) => {
            const subscription = this.subscription;
            if (this.mqttClient !== client || !subscription?.context.isActive()) return;
            const data = await DataUtil.applyFilterAsync({topic, message: message.toString()}, subscription.filter);
            if (this.mqttClient === client && subscription.context.isActive()) subscription.context.emit('message', data);
        });
        return client;
    }

    execute(context: BlueprintNodeExecutionContext, params: unknown): void {
        const {anchorId, anchorType} = context;
        if (this.disposed || !context.isActive() || anchorType === AnchorPointType.OUTPUT) return;
        if (anchorId !== 'subscribe' && anchorId !== 'publish') return;
        if (anchorId === 'subscribe' && this.subscription) return;

        const {host, port, path = '/mqtt', topics, qos = 0, filter, ...options} = this.config?.nodeConfig ?? {};
        const topicList = typeof topics === 'string' ? parseMqttTopics(topics).filter(Boolean) : [];
        if (!host || !port || topicList.length === 0) {
            console.error('MQTT配置信息缺失');
            return;
        }
        const client = this.mqttClient ?? this.connect(
            `${host}:${port}${path}`, ObjectUtil.removeEmptyKeys(options) as IClientOptions, context, params,
        );
        if (anchorId === 'subscribe') {
            // Subscribe once per client. MQTT.js restores the subscription when it reconnects.
            this.subscription = {context, filter};
            client.subscribe(topicList, {qos}, error => {
                if (this.mqttClient !== client || !error) return;
                this.subscription = undefined;
                console.warn('无法订阅该服务器', error.message);
            });
            return;
        }

        const data = typeof params === 'string' ? params : JSON.stringify(params);
        for (const topic of topicList) client.publish(topic, data);
    }

    getNodeInfo(nodeId: string): NodeInfoType | null {
        return {
            id: nodeId,
            name: "MQTT",
            type: "BPMqttNode",
            input: [
                {
                    id: nodeId + ':subscribe:' + AnchorPointType.INPUT,
                    name: "订阅主题",
                    type: AnchorPointType.INPUT
                },
                {
                    id: nodeId + ':publish:' + AnchorPointType.INPUT,
                    name: "发送数据",
                    type: AnchorPointType.INPUT
                }
            ],
            output: [
                {
                    id: nodeId + ":connect:" + AnchorPointType.OUTPUT,
                    name: "打开连接时",
                    type: AnchorPointType.OUTPUT
                },
                {
                    id: nodeId + ":message:" + AnchorPointType.OUTPUT,
                    name: "接收数据时",
                    type: AnchorPointType.OUTPUT
                },
                {
                    id: nodeId + ":close:" + AnchorPointType.OUTPUT,
                    name: "连接关闭时",
                    type: AnchorPointType.OUTPUT
                },
            ]
        };
    }


    destroy(): void {
        this.disposed = true;
        const client = this.mqttClient;
        this.mqttClient = null;
        this.subscription = undefined;
        try { client?.end(!client.connected); } finally { super.destroy(); }
    }

}
