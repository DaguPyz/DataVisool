/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';

export function createLoopContainerPlugin(): Plugin {
    return {
        id: 'loop-container',
        version: '0.1.0',
        requires: ['designerLayerRenderers'],
        provides: [],
        async activate(context) {
            const {default: LoopContainerDefinition} = await import('./LoopContainerDefinition.ts');
            context.onDispose(context.designerLayerRenderers.registerComponent({
                definition: new LoopContainerDefinition(),
                emitsLoaded: true,
                bindCanvas(controller, host) { controller.bindCanvas(host); },
            }));
        },
    };
}
