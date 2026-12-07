/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {getContext} from '@/visloom/index.ts';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {LocalizedText} from '@datavisool/ui/basic';
import {useContext, useEffect, useRef} from 'react';
import {observer} from 'mobx-react';
import {isEqual} from 'lodash';
import type {ConfigPanelProps} from '@datavisool/sdk/host';
import type {AbstractDesignerController} from '@datavisool/sdk/core';
import type {DataConfigType} from '@datavisool/sdk/types';
import type {EditorInspectorDomain} from '@datavisool/sdk/plugin/contracts/editorInspector';
import {normalizeDataConfigAsync} from '@/util/DataSourceConfigUtil.ts';
import DataSourceConfig from '@/shared/designer/data-source/DataSourceConfig.tsx';
import {isDataConfigControllerCurrent} from '@/shared/designer/data-source/DataConfigControllerGuard.ts';
import {useEditorScene} from '@/shared/designer/EditorWorkspaceContext.ts';
import {InspectorDomainContext} from '../InspectorDomainContext.ts';

const staleTest = () => new DOMException('The editor scene is no longer active.', 'AbortError');
const defaultDataSource: DataConfigType = {sourceType: 'static'};
const testConfig = <T,>(domain: EditorInspectorDomain, id: string, kind: string, config: T, isCurrent: () => boolean): T => {
    if (!isCurrent()) throw staleTest();
    const prepared = domain.prepareDataSourceTest(id, kind, config);
    if (prepared === undefined || !isCurrent()) throw staleTest();
    return prepared as T;
};

export default observer(function DataConfigImpl(props: ConfigPanelProps) {
    const globalMessage = getContext().get(globalMessageKey);
    const context = useContext(InspectorDomainContext);
    const scene = useEditorScene();
    const controller = props.controller as AbstractDesignerController & {isCurrent?: () => boolean};
    const activeRef = useRef(true);
    useEffect(() => {
        activeRef.current = true;
        return () => { activeRef.current = false; };
    }, []);
    const componentId = context?.target.id;
    const readDataSource = (): DataConfigType | undefined => controller.getConfig()?.data;
    const dataSource = readDataSource() ?? defaultDataSource;
    let expectedForSave = dataSource;
    const isReadable = () => activeRef.current && controller.isCurrent?.() === true && context?.domain.isActive() === true;
    const isCurrent = () => isReadable() && context?.canEdit() === true;
    const isCurrentDataSource = (expected = dataSource) => isCurrent() && isEqual(expected, readDataSource() ?? defaultDataSource);
    if (!context || !componentId || !isReadable()) return null;
    const dataContext = context.domain.readDataSourceContext(componentId);
    if (!dataContext) return null;
    const variables = scene?.variables;
    const globalVariableOptions = (variables?.list() ?? []).map(item => ({label: item.key, value: item.id}));
    const readGlobalVariableValue = (id: string) => isCurrent() ? variables?.read(id)?.value : undefined;
    const changeComponentData = (data: unknown) => {
        if (!isCurrent() || !isDataConfigControllerCurrent(controller, componentId, {})) return;
        const previous = readDataSource();
        if (!isEqual(dataSource, previous ?? defaultDataSource)) return;
        controller.changeData(data);
        const current = readDataSource();
        // Accept this render's result write when saving from the same form callbacks.
        if (current && isEqual(current, {...previous, value: current.value})) expectedForSave = current;
    };
    const onSave = async (config: DataConfigType, testResult?: unknown) => {
        const expected = expectedForSave;
        if (!isCurrentDataSource(expected)) return;
        const normalized = await context.trackTask(normalizeDataConfigAsync(dataSource, config as Record<string, any>));
        if (!isCurrentDataSource(expected) || !isDataConfigControllerCurrent(controller, componentId, {})) return;
        controller.update({data: normalized} as any, {reRender: false});
        if (normalized.sourceType === 'static') controller.changeData(testResult ?? normalized.value);
        if (!isCurrent()) return;
        globalMessage.success(<LocalizedText source={"配置项已保存"}/>);
    };

    return (
        <DataSourceConfig
            data={dataSource}
            range={dataContext.sourceTypes?.filter(type => type !== undefined)}
            staticDataDraftValue={dataContext.staticDataDraftValue}
            staticDataSeedKey={dataContext.staticDataSeedKey}
            globalVariableOptions={globalVariableOptions}
            readGlobalVariableValue={readGlobalVariableValue}
            onSave={onSave}
            prepareTest={(kind, config) => testConfig(context.domain, componentId, kind, config, isCurrentDataSource)}
            publishTestResult={changeComponentData}
        />
    );
});
