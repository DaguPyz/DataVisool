/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {GlobalModal, globalModal} from '@datavisool/ui';
import type {Plugin} from '@datavisool/sdk/plugin';
import {globalModalKey} from '@datavisool/sdk/plugin/contracts/globalModal';
import {uiKey} from '@datavisool/sdk/plugin/contracts/ui';
import {confirmUntilAborted} from './confirmUntilAborted.ts';

/**
 * 挂载全局弹框并提供确认、提示和关闭操作，停用时清理弹框。
 * @pluginDocs
 */
export function createGlobalModalPlugin(): Plugin {
    return {
        id: 'global-modal',
        name: '全局对话框',
        category: 'system',
        version: '0.1.0',
        requires: [uiKey],
        provides: [globalModalKey],
        activate(context) {
            const overlay = context.get(uiKey).registerOverlay({id: 'global-modal', View: GlobalModal});
            context.onDispose(() => globalModal.destroy());
            context.onDispose(overlay.dispose);
            const api = globalModal.modalApi;
            context.provide(globalModalKey, {
                ...api,
                confirmUntilAborted(signal, cancelled, createConfig) {
                    return confirmUntilAborted(api, signal, cancelled, createConfig);
                },
            });
        },
    };
}
