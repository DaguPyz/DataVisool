/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {} from '@datavisool/sdk/plugin/contracts/globalMessage';

export function createScreenReferencePlugin(): Plugin {
    return {
        id: 'screen-reference',
        version: '0.1.0',
        requires: ['designerLayerRenderers', 'backendRequest', 'globalMessage'],
        provides: [],
        async activate(context) {
            const {default: ScreenReferenceDefinition} = await import('./ScreenReferenceDefinition.ts');
            const {backendRequest, globalMessage} = context;
            context.onDispose(context.designerLayerRenderers.registerComponent({
                definition: new ScreenReferenceDefinition(),
                bindCanvas(controller, host) { controller.bindCanvas(host, backendRequest, globalMessage); },
            }));
        },
    };
}
