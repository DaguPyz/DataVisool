/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ComponentType} from 'react';
import type {DataConfigType} from '../../types.js';
import type {DesignerComponentDataAccess} from './projectLoading.js';
import {createServiceKey, type ServiceType} from '../../plugin.js';

/** Data sources are stored in the existing component data object. */
export type RegisteredDataSourceConfig = Omit<DataConfigType, 'sourceType'> & {
    sourceType?: string;
} & Record<string, unknown>;

export interface DataSourceRuntimeContext {
    /** A one-shot consumer should not start a refresh timer. */
    readonly singleTrigger: boolean;
    /** Aborted before cleanup when the run is replaced, paused, or disposed. */
    readonly signal: AbortSignal;
    readonly dataAccess?: DesignerComponentDataAccess;
    isActive(): boolean;
    readVariableById(id: string): {value: unknown} | undefined;
    readVariableByKey(key: string): {value: unknown} | undefined;
    reportMissingVariable?(key: string): void;
    publish(data: unknown): void;
    fail(): void;
}

export interface DataSourceEditorProps {
    readonly config: RegisteredDataSourceConfig;
    readonly globalVariableOptions: DataSourceFormProps['globalVariableOptions'];
    readonly readGlobalVariableValue: DataSourceFormProps['readGlobalVariableValue'];
    readonly staticDataDraftValue?: unknown;
    readonly staticDataSeedKey?: string;
    readonly saveUnchangedStaticData?: boolean;
    save(config: RegisteredDataSourceConfig, testResult?: unknown): void;
    prepareTest(config: unknown): unknown;
    publishTestResult(data: unknown): void;
}

export interface DataSourceRegistration {
    readonly sourceType: string;
    readonly label: string;
    readonly Editor?: ComponentType<DataSourceEditorProps>;
    /** Start delivery and return cleanup for any ongoing resources. */
    start(config: RegisteredDataSourceConfig, context: DataSourceRuntimeContext): void | (() => void);
    normalize?(previous: RegisteredDataSourceConfig, config: RegisteredDataSourceConfig):
        RegisteredDataSourceConfig | Promise<RegisteredDataSourceConfig>;
    readVariableReferences?(config: RegisteredDataSourceConfig): {keys?: readonly string[]; ids?: readonly string[]};
    prepareTest?(config: unknown, readVariable: DataSourceRuntimeContext['readVariableByKey']): unknown;
}

export interface DataSourceFormProps {
    sourceLabel?: string;
    data: DataConfigType;
    onSave?: (config: DataConfigType, testResult?: unknown) => void;
    staticDataDraftValue?: unknown;
    staticDataSeedKey?: string;
    saveUnchangedStaticData?: boolean;
    range?: readonly string[];
    globalVariableOptions: readonly {label: string; value: string}[];
    readGlobalVariableValue: (id: string) => unknown;
    prepareTest?: (sourceType: string, config: unknown) => unknown;
    publishTestResult?: (data: unknown) => void;
}

export interface DataSourcesService {
    readonly ConfigForm: ComponentType<DataSourceFormProps>;
    /** Register a project-persisted sourceType. Register the disposer with the provider plugin. */
    registerSource(source: DataSourceRegistration): () => void;
    getSource(sourceType: string): DataSourceRegistration | undefined;
    listSources(): readonly DataSourceRegistration[];
    subscribe(listener: () => void): () => void;
}

export const dataSourcesKey = createServiceKey<DataSourcesService>('dataSources');

declare module '../../plugin.js' {
    interface PluginServices {
        dataSources: ServiceType<typeof dataSourcesKey>;
    }
}
