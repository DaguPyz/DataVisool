/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {MessageOne} from '@icon-park/react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {BPPopupBoxNodeConfig} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import type {} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {EnabledConfigView} from '@/framework/blueprint/loadEnabledConfig.ts';

export function createBlueprintPopupBoxNodePlugin(): Plugin {
    return {
        id: 'blueprint-node-popup-box',
        version: '0.1.0',
        requires: ['blueprintNodes', 'globalMessage'],
        provides: [],
        activate(context) {
            const {globalMessage} = context;
            const unregister = context.blueprintNodes.register({
                type: 'BPPopupBoxNode',
                editor: {
                    name: '弹框',
                    order: 8,
                    color: '#154f73',
                    icon: MessageOne,
                    editableTitle: true,
                    BasicConfigView: EnabledConfigView,
                    ConfigView: lazy(() => import('./PopupBoxNodeConfig.tsx').then(module => ({default: module.PopupBoxNodeConfig}))),
                },
                async loadController() {
                    const {default: Controller} = await import('./BPPopupBoxNodeController.ts');
                    return config => new Controller(config as BPPopupBoxNodeConfig | undefined, globalMessage);
                },
            });
            context.onDispose(unregister);
        },
    };
}
