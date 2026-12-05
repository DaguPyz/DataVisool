import {useState, useSyncExternalStore} from 'react';
import type {ServiceType} from '@datavisool/sdk/plugin';
import type {weatherKey} from './weather';

export default function WeatherPanel({read, subscribe}: {
    read(): ServiceType<typeof weatherKey> | undefined;
    subscribe(notify: () => void): () => void;
}) {
    const query = useSyncExternalStore(subscribe, read);
    const [forecast, setForecast] = useState('');
    return <section>
        <h1>天气面板</h1>
        <button disabled={!query} onClick={() => setForecast(query?.forecast('杭州') ?? '')}>查询天气</button>
        <output>{query ? forecast : '等待天气查询服务'}</output>
    </section>;
}
