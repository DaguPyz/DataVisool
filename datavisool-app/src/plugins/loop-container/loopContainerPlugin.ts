/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';

export function createLoopContainerPlugin(): Plugin {
    return {
        id: 'loop-container',
        name: '循环容器',
        description: '按数据项重复渲染容器中的子图层。',
        logo: {type: 'icon', name: 'IconLoop'},
        category: 'component',
        version: '0.1.0',
        requires: [designerLayerRenderersKey, i18nKey],
        provides: [],
        async activate(context) {
            const {default: LoopContainerDefinition} = await import('./LoopContainerDefinition.ts');
            context.onDispose(context.get(designerLayerRenderersKey).registerComponent({
                definition: new LoopContainerDefinition(),
                emitsLoaded: true,
                bindCanvas(controller, host) { controller.bindCanvas(host); },
            }));
        },
    };
}
