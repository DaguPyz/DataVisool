/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import {blueprintRuntimeKey} from '@datavisool/sdk/plugin/contracts/blueprintRuntime';
import {blueprintNodesKey} from '@datavisool/sdk/plugin/contracts/editorBlueprint';

export function createBlueprintRuntimePlugin(): Plugin {
    return {
        id: 'blueprint-runtime',
        name: '蓝图运行时',
        category: 'service',
        version: '0.1.0',
        requires: [],
        provides: [blueprintRuntimeKey, blueprintNodesKey],
        async activate(context) {
            const {createBlueprintRuntime} = await import('./internal/createBlueprintRuntime.ts');
            const blueprint = createBlueprintRuntime();
            context.onDispose(blueprint.dispose);
            context.provide(blueprintRuntimeKey, blueprint.runtime);
            context.provide(blueprintNodesKey, {register: blueprint.register}, {register: 'cleanup'});
        },
    };
}
