/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import {IconChat} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {blueprintNodesKey, type BPPopupBoxNodeConfig} from '@datavisool/sdk/plugin/contracts/editorBlueprint';

export function createBlueprintPopupBoxNodePlugin(): Plugin {
    return {
        id: 'blueprint-node-popup-box',
        name: '蓝图弹框节点',
        category: 'editor',
        version: '0.1.0',
        requires: [blueprintNodesKey],
        provides: [],
        activate(context) {
            const unregister = context.get(blueprintNodesKey).register({
                type: 'BPPopupBoxNode',
                editor: {
                    name: '弹框',
                    order: 8,
                    color: '#154f73',
                    icon: IconChat,
                    editableTitle: true,
                    ConfigView: lazy(() => import('./PopupBoxNodeConfig.tsx').then(module => ({default: module.PopupBoxNodeConfig}))),
                },
                async loadController() {
                    const {default: Controller} = await import('./BPPopupBoxNodeController.ts');
                    return config => new Controller(config as BPPopupBoxNodeConfig | undefined);
                },
            });
            context.onDispose(unregister);
        },
    };
}
