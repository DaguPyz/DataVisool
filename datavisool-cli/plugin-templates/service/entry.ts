import type {PluginContext} from '@datavisool/sdk/plugin';
import {weatherKey} from './weather';

export function activate(context: PluginContext) {
    context.provide(weatherKey, {forecast: city => city + ' 22°C'});
}
