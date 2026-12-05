import {createServiceKey} from '@datavisool/sdk/plugin';

export const weatherKey = createServiceKey<{forecast(city: string): string}>('acme.weatherQuery');
