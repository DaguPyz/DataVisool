/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {comparer, observable, reaction, runInAction} from 'mobx';
import type {Plugin} from '@datavisool/sdk/plugin';
import {dataSourcesKey, type DataSourceRegistration, type DataSourcesService} from '@datavisool/sdk/plugin/contracts/dataSources';
import {createBuiltinSources} from './builtinSources.ts';

export function createDataSourcePlugin(): Plugin {
    return {
        id: 'data-source',
        name: '数据源',
        description: '为项目和组件提供获取数据源及查询结果的能力。',
        logo: {type: 'icon', name: 'IconDatabase'},
        category: 'service',
        version: '0.1.0',
        requires: [],
        provides: [dataSourcesKey],
        activate(context) {
            const sources = new Map<string, DataSourceRegistration>();
            const listeners = new Set<() => void>();
            const snapshot = observable.box<readonly DataSourceRegistration[]>([], {deep: false});
            let active = true;
            const publish = () => runInAction(() => snapshot.set(Object.freeze([...sources.values()])));
            const stopNotifying = reaction(() => snapshot.get(), () => {
                listeners.forEach(listener => {
                    try { listener(); }
                    catch (error) { console.error('Failed to notify a data source registry subscriber.', error); }
                });
            }, {equals: comparer.shallow});
            const registerSource = (source: DataSourceRegistration) => {
                if (!active) throw new Error('Data sources are no longer active.');
                const key = source.sourceType;
                if (!key.trim() || sources.has(key))
                    throw new Error(`Data source '${key}' needs a unique sourceType.`);
                const registration = Object.freeze({...source});
                sources.set(key, registration);
                publish();
                return () => {
                    if (sources.get(key) !== registration) return;
                    sources.delete(key);
                    publish();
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
                listSources: () => snapshot.get(),
                subscribe(listener) {
                    listeners.add(listener);
                    return () => { listeners.delete(listener); };
                },
            };
            context.provide(dataSourcesKey, service, {registerSource: 'cleanup'});
            context.onDispose(() => {
                active = false;
                sources.clear();
                publish();
                stopNotifying();
                listeners.clear();
            });
        },
    };
}
