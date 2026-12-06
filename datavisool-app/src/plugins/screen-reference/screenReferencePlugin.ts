/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';

export function createScreenReferencePlugin(): Plugin {
    return {
        id: 'screen-reference',
        name: '子屏引用',
        description: '在当前画布中引用并显示项目中的其他子屏。',
        logo: {type: 'icon', name: 'IconLinkTarget'},
        category: 'component',
        version: '0.1.0',
        requires: [designerLayerRenderersKey, backendRequestKey, globalMessageKey, i18nKey],
        provides: [],
        async activate(context) {
            const {default: ScreenReferenceDefinition} = await import('./ScreenReferenceDefinition.ts');
            const backendRequest = context.get(backendRequestKey);
            const globalMessage = context.get(globalMessageKey);
            context.onDispose(context.get(designerLayerRenderersKey).registerComponent({
                definition: new ScreenReferenceDefinition(),
                bindCanvas(controller, host) { controller.bindCanvas(host, backendRequest, globalMessage); },
            }));
        },
    };
}
