/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {dataSourcesKey, type DataSourceRegistration, type DataSourcesService} from '@datavisool/sdk/plugin/contracts/dataSources';
import {createBuiltinSources} from './builtinSources.ts';

export function createDataSourcePlugin(): Plugin {
    return {
        id: 'data-source',
        name: '数据源',
        category: 'service',
        version: '0.1.0',
        requires: [],
        provides: [dataSourcesKey],
        activate(context) {
            const sources = new Map<string, DataSourceRegistration>();
            const listeners = new Set<() => void>();
            let snapshot: readonly DataSourceRegistration[] = [];
            let active = true;
            const notify = () => {
                snapshot = Object.freeze([...sources.values()]);
                listeners.forEach(listener => {
                    try { listener(); }
                    catch (error) { console.error('Failed to notify a data source registry subscriber.', error); }
                });
            };
            const registerSource = (source: DataSourceRegistration) => {
                if (!active) throw new Error('Data sources are no longer active.');
                const key = source.sourceType;
                if (!key.trim() || sources.has(key))
                    throw new Error(`Data source '${key}' needs a unique sourceType.`);
                const registration = Object.freeze({...source});
                sources.set(key, registration);
                notify();
                return () => {
                    if (sources.get(key) !== registration) return;
                    sources.delete(key);
                    notify();
                };
            };
            createBuiltinSources().forEach(registerSource);
            const service: DataSourcesService = {
                ConfigForm: lazy(async () => {
                    const {default: Form} = await import('./DataSourceForm.tsx');
                    return {default: props => <Form {...props} sources={service}/>};
                }),
                registerSource,
                getSource: key => sources.get(key),
                listSources: () => snapshot,
                subscribe(listener) {
                    listeners.add(listener);
                    return () => { listeners.delete(listener); };
                },
            };
            context.provide(dataSourcesKey, service);
            context.onDispose(() => {
                active = false;
                sources.clear();
                notify();
                listeners.clear();
            });
        },
    };
}
