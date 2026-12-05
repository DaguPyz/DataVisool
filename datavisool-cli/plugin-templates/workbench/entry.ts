import {createElement, lazy} from 'react';
import type {PluginContext, ServiceType} from '@datavisool/sdk/plugin';
import {workbenchPagesKey} from '@datavisool/sdk/plugin/contracts/workbenchPages';
import {weatherKey} from './weather';

const Panel = lazy(() => import('./WeatherPanel'));

export function activate(context: PluginContext) {
    let service: ServiceType<typeof weatherKey> | undefined;
    const listeners = new Set<() => void>();
    const read = () => service;
    const subscribe = (notify: () => void) => {
        listeners.add(notify);
        return () => { listeners.delete(notify); };
    };
    const setService = (value: typeof service) => {
        service = value;
        for (const notify of listeners) notify();
    };
    context.onRuntimeService(weatherKey, query => {
        setService(query);
        return () => setService(undefined);
    });
    const page = context.get(workbenchPagesKey).registerPage({
        key: 'weather', menu: {label: '天气面板', order: 180},
        render: () => createElement(Panel, {read, subscribe}),
    });
    context.onStop(page);
    context.onDispose(page.dispose);
}
