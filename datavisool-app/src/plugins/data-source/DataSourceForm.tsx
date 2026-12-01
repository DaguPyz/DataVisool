/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {Suspense, useEffect, useState, useSyncExternalStore} from 'react';
import {DatavisoolGUI, type Control, type FieldChangeData} from '@datavisool/ui';
import type {DataConfigType} from '@datavisool/sdk/types';
import type {DataSourceFormProps, DataSourcesService, RegisteredDataSourceConfig} from '@datavisool/sdk/plugin/contracts/dataSources';
import './DataSourceConfig.less';

export default function DataSourceForm(props: DataSourceFormProps & {sources: DataSourcesService}) {
    const {data, range, sources} = props;
    const sourceOptions = useSyncExternalStore(sources.subscribe, sources.listSources)
        .filter(source => source.Editor && (!range?.length || range.includes(source.sourceType)))
        .map(source => ({value: source.sourceType, label: source.label}));
    const savedType = data.sourceType ?? 'static';
    const [selectedType, setSelectedType] = useState<string>(savedType);
    useEffect(() => setSelectedType(savedType), [savedType]);
    const savedSource = sources.getSource(savedType);
    if (data.sourceType && !savedSource?.Editor && selectedType === savedType && (!range?.length || range.includes(savedType))) {
        sourceOptions.unshift({value: savedType, label: savedSource?.label ?? savedType});
    }
    const currentType = sourceOptions.some(item => item.value === selectedType)
        ? selectedType : sourceOptions[0]?.value;
    const source = currentType ? sources.getSource(currentType) : undefined;
    const Editor = source?.Editor;
    const schema: Control = {
        type: 'grid',
        config: {gridGap: '10px'},
        children: [{
            key: 'sourceType',
            label: props.sourceLabel ?? '数据源',
            type: 'select',
            reRender: true,
            value: currentType,
            config: {options: sourceOptions, containerStyle: {marginBottom: 10}},
        }],
    };
    const onChange = ({data: value}: FieldChangeData) => setSelectedType(String(value));
    const save = async (config: RegisteredDataSourceConfig, testResult?: unknown) => {
        if (!source || sources.getSource(source.sourceType) !== source) return;
        const patch = {...config, sourceType: source.sourceType};
        const normalized = source.normalize ? await source.normalize(data as RegisteredDataSourceConfig, patch) : patch;
        if (sources.getSource(source.sourceType) !== source) return;
        props.onSave?.({...normalized, sourceType: source.sourceType} as DataConfigType, testResult);
    };
    return (
        <div className="data-config">
            <DatavisoolGUI schema={schema} onFieldChange={onChange}/>
            {Editor && source && <Suspense fallback={null}>
                <Editor key={source.sourceType}
                        config={data as RegisteredDataSourceConfig}
                        save={save}
                        globalVariableOptions={props.globalVariableOptions}
                        readGlobalVariableValue={props.readGlobalVariableValue}
                        staticDataDraftValue={props.staticDataDraftValue}
                        staticDataSeedKey={props.staticDataSeedKey}
                        saveUnchangedStaticData={props.saveUnchangedStaticData}
                        prepareTest={config => props.prepareTest ? props.prepareTest(source.sourceType, config) : config}
                        publishTestResult={result => props.publishTestResult?.(result)}/>
            </Suspense>}
        </div>
    );
}
