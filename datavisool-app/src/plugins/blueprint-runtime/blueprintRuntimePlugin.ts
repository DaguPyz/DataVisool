/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/blueprintRuntime';
import type {} from '@datavisool/sdk/plugin/contracts/editorBlueprint';

export function createBlueprintRuntimePlugin(): Plugin {
    return {
        id: 'blueprint-runtime',
        version: '0.1.0',
        requires: [],
        provides: ['blueprintRuntime', 'blueprintNodes'],
        async activate(context) {
            const {createBlueprintRuntime} = await import('./internal/createBlueprintRuntime.ts');
            const blueprint = createBlueprintRuntime();
            context.onDispose(blueprint.dispose);
            context.provide('blueprintRuntime', blueprint.runtime);
            context.provide('blueprintNodes', {register: blueprint.register});
        },
    };
}
