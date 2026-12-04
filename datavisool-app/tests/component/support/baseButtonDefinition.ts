/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {PluginContext} from '@datavisool/sdk/plugin';
import {createBaseButtonPlugin} from '@/plugins/components/base-button/plugin.ts';
import DesignerDefinitionRegistry from '@/plugins/designer-runtime/internal/designer/loader/DesignerDefinitionRegistry.ts';

export function registerBaseButton(registry = new DesignerDefinitionRegistry()) {
    void createBaseButtonPlugin().activate({
        get: () => registry,
        onStop: () => undefined,
        onDispose: () => () => undefined,
    } as unknown as PluginContext);
    return registry.readReactDefinition('BaseButton')!;
}
