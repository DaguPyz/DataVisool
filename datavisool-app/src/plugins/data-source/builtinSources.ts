/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {DataSourceRegistration, DataSourceRuntimeContext, RegisteredDataSourceConfig} from '@datavisool/sdk/plugin/contracts/dataSources';
import DataUtil from '@/util/DataUtil.ts';
import {normalizeDataConfigAsync} from '@/util/DataSourceConfigUtil.ts';
import {BuiltinSourceTransport} from './BuiltinSourceTransport.ts';
import {prepareVariableConfig, variableExpressions} from './sourceVariables.ts';

type StartTransport = (transport: BuiltinSourceTransport, config: RegisteredDataSourceConfig) => unknown;

function loadEditor(name: keyof typeof import('./builtinSourceEditors.tsx')) {
    return lazy(async () => ({default: (await import('./builtinSourceEditors.tsx'))[name]}));
}

function transportSource(
    sourceType: string, label: string, editor: Parameters<typeof loadEditor>[0], start: StartTransport,
    branch: string, textFields: string[], jsonFields: string[] = [],
): DataSourceRegistration {
    return {
        sourceType, label, Editor: loadEditor(editor),
        start(config, context) {
            const transport = new BuiltinSourceTransport(context);
            try {
                void start(transport, config);
            } catch (error) {
                transport.dispose();
                throw error;
            }
            return transport.dispose;
        },
        readVariableReferences(config) {
            const data = config[branch] as Record<string, unknown> | undefined;
            if (!data) return {};
            if (branch === 'globalVariable') {
                return {ids: typeof data.gvId === 'string' ? [data.gvId] : []};
            }
            return {keys: [
                ...textFields.flatMap(key => typeof data[key] === 'string' ? variableExpressions(data[key]) : []),
                ...jsonFields.flatMap(key => variableExpressions(JSON.stringify(data[key]) ?? '')),
            ]};
        },
        prepareTest: (config, readVariable) => prepareVariableConfig(config, textFields, jsonFields, readVariable),
    };
}

export function createBuiltinSources(): DataSourceRegistration[] {
    const normalize: DataSourceRegistration['normalize'] = async (previous, config) =>
        await normalizeDataConfigAsync(previous, config) as RegisteredDataSourceConfig;
    const staticSource: DataSourceRegistration = {
        sourceType: 'static',
        label: '静态数据',
        Editor: loadEditor('StaticEditor'),
        start(config, context: DataSourceRuntimeContext) {
            if (!config.staticData) return;
            void DataUtil.getStaticDataAsync(config.staticData).then(value => {
                if (context.isActive()) {
                    config.value = value;
                    context.publish(value);
                }
            }).catch(() => context.fail());
        },
    };
    return [
        staticSource,
        transportSource('api', '接口(API)', 'ApiEditor', (transport, config) => transport.doApi(config.apiData!), 'apiData', ['url', 'filter'], ['params', 'headers']),
        transportSource('commonApi', '公共API', 'CommonApiEditor', (transport, config) => transport.doCommonApi(config.commonApi!), 'commonApi', ['filter']),
        transportSource('database', '数据库', 'DatabaseEditor', (transport, config) => transport.doDatabase(config.database!), 'database', ['sql', 'filter']),
        transportSource('globalVariable', '全局变量', 'GlobalVariableEditor', (transport, config) => transport.doGlobalVariableData(config.globalVariable!), 'globalVariable', []),
        transportSource('webSocket', 'WebSocket', 'WebSocketEditor', (transport, config) => transport.doWebSocket(config.webSocket!), 'webSocket', ['url', 'filter']),
        transportSource('mqtt', 'mqtt', 'MqttEditor', (transport, config) => transport.doMqtt(config.mqtt!), 'mqtt', ['host', 'topics', 'filter']),
    ].map(source => ({...source, normalize}));
}
