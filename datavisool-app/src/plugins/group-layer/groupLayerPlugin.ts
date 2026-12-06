/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';

/** Renders grouped layers and exposes their visibility and events to blueprints. */
export function createGroupLayerPlugin(): Plugin {
    return {
        id: 'group-layer',
        name: '图层组',
        description: '把多个图层编成一个组，以便组织和操作。',
        logo: {type: 'icon', name: 'IconGroup'},
        category: 'component',
        version: '0.1.0',
        requires: [designerLayerRenderersKey],
        provides: [],
        async activate(context) {
            const [{default: GroupLayer}, {default: GroupLayerDefinition}] = await Promise.all([
                import('./GroupLayer.tsx'),
                import('./GroupLayerDefinition.ts'),
            ]);
            context.onDispose(context.get(designerLayerRenderersKey).register({definition: new GroupLayerDefinition(), View: GroupLayer}));
        },
    };
}
