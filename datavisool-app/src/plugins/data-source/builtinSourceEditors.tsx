/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {DataSourceEditorProps} from '@datavisool/sdk/plugin/contracts/dataSources';
import {StaticDataConfig} from '@/comps/common-component/data-source-config/StaticDataConfig.tsx';
import {ApiDataConfig} from '@/comps/common-component/data-source-config/ApiDataConfig.tsx';
import {DatabaseDataConfig} from '@/comps/common-component/data-source-config/DatabaseConfig.tsx';
import CommonApiConfig from '@/comps/common-component/data-source-config/CommonApiConfig.tsx';
import {GlobalVariableConfig} from '@/comps/common-component/data-source-config/GlobalVariableConfig.tsx';
import {WebSocketConfig} from '@/comps/common-component/data-source-config/WebSocketConfig.tsx';
import {MQTTConfig} from '@/comps/common-component/data-source-config/MQTTConfig.tsx';
import DataUtil from '@/util/DataUtil.ts';

export function StaticEditor(props: DataSourceEditorProps) {
    return <StaticDataConfig key={props.staticDataSeedKey ?? 'static-data'}
                             data={DataUtil.getStaticDataConfig(props.config as Parameters<typeof DataUtil.getStaticDataConfig>[0])!}
                             saveUnchanged={props.saveUnchangedStaticData}
                             draftValue={props.staticDataDraftValue}
                             defaultValue={props.config.value}
                             onSave={(staticData, value) => props.save({sourceType: 'static', staticData, value}, value)}/>;
}

export function ApiEditor({config, save, prepareTest, publishTestResult}: DataSourceEditorProps) {
    return <ApiDataConfig data={config.apiData!}
                          doTestBefore={data => prepareTest(data) as typeof data}
                          doTestAfter={publishTestResult}
                          onSave={(apiData, value) => save({sourceType: 'api', apiData, value}, value)}/>;
}

export function CommonApiEditor({config, save, prepareTest, publishTestResult}: DataSourceEditorProps) {
    return <CommonApiConfig data={config.commonApi!}
                            doTestBefore={data => prepareTest(data) as typeof data}
                            doTestAfter={publishTestResult}
                            onSave={(commonApi, value) => save({sourceType: 'commonApi', commonApi, value}, value)}/>;
}

export function DatabaseEditor({config, save, prepareTest, publishTestResult}: DataSourceEditorProps) {
    return <DatabaseDataConfig data={config.database!}
                               doTestBefore={data => prepareTest(data) as typeof data}
                               doTestAfter={publishTestResult}
                               onSave={(database, value) => save({sourceType: 'database', database, value}, value)}/>;
}

export function GlobalVariableEditor(props: DataSourceEditorProps) {
    return <GlobalVariableConfig data={props.config.globalVariable!}
                                 options={props.globalVariableOptions}
                                 readValue={props.readGlobalVariableValue}
                                 doTestBefore={data => props.prepareTest(data) as typeof data}
                                 doTestAfter={props.publishTestResult}
                                 onSave={(globalVariable, value) => props.save({sourceType: 'globalVariable', globalVariable, value}, value)}/>;
}

export function WebSocketEditor({config, save, prepareTest, publishTestResult}: DataSourceEditorProps) {
    return <WebSocketConfig data={config.webSocket!}
                            doTestBefore={data => prepareTest(data) as typeof data}
                            doTestAfter={publishTestResult}
                            onSave={(webSocket, value) => save({sourceType: 'webSocket', webSocket: webSocket!, value}, value)}/>;
}

export function MqttEditor({config, save, prepareTest, publishTestResult}: DataSourceEditorProps) {
    return <MQTTConfig data={config.mqtt!}
                       doTestBefore={data => prepareTest(data) as typeof data}
                       doTestAfter={publishTestResult}
                       onSave={(mqtt, value) => save({sourceType: 'mqtt', mqtt: mqtt!, value}, value)}/>;
}
