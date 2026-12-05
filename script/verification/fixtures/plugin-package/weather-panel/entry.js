import {createElement, useState, useSyncExternalStore} from 'react';
import {workbenchPagesKey} from '@datavisool/sdk/plugin/contracts/workbenchPages';

export function activate(context) {
    let service;
    const listeners = new Set();
    const subscribe = listener => {
        listeners.add(listener);
        return () => listeners.delete(listener);
    };
    const getService = () => service;
    const setService = next => {
        service = next;
        for (const notify of listeners) notify();
    };
    context.onRuntimeService('acme.weatherQuery', query => {
        setService(query);
        return () => setService(undefined);
    });

    function WeatherPanel() {
        const query = useSyncExternalStore(subscribe, getService);
        const [forecast, setForecast] = useState('');
        return createElement('section', null,
            createElement('h1', null, '天气面板'),
            createElement('button', {disabled: !query, onClick: () => setForecast(query.forecast('杭州'))}, '查询天气'),
            createElement('output', null, query ? forecast : '等待天气查询服务'),
        );
    }
    const page = context.get(workbenchPagesKey).registerPage({
        key: 'weather', menu: {label: '天气面板', order: 180}, render: () => createElement(WeatherPanel),
    });
    context.onStop(page);
    context.onDispose(page.dispose);
}
