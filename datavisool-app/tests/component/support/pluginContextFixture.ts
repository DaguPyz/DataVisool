/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {PluginContext, ServiceType} from '@datavisool/sdk/plugin';

/** Give direct activation fixtures the same service lookup surface as Visloom. */
export function withServiceLookup<Context extends object>(context: Context): Context & Pick<PluginContext, 'get'> {
    return Object.assign(context, {
        get<Key extends string>(key: Key): ServiceType<Key> {
            return Reflect.get(context, key) as ServiceType<Key>;
        },
    });
}
