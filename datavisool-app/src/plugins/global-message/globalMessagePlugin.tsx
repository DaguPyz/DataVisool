/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {GlobalMessage, globalMessage} from '@datavisool/ui';
import type {Plugin} from '@datavisool/sdk/plugin';
import {globalMessageKey, type GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {uiKey} from '@datavisool/sdk/plugin/contracts/ui';

/**
 * 挂载全局消息，提供短提示和可主动关闭的进度提示，停用时清理消息。
 * @pluginDocs
 */
export function createGlobalMessagePlugin(): Plugin {
    return {
        id: 'global-message',
        name: '全局消息',
        description: '提供可在应用任意页面使用的提示消息。',
        logo: {type: 'icon', name: 'IconMessage'},
        category: 'system',
        version: '0.1.0',
        requires: [uiKey],
        provides: [globalMessageKey],
        activate(context) {
            let active = true;
            const api = globalMessage.messageApi;
            const whileActive = <Args extends unknown[], Result>(run: (...args: Args) => Result, inactive: Result) =>
                (...args: Args) => active ? run(...args) : inactive;
            const done = Promise.resolve();
            const service: GlobalMessageService = {
                open: whileActive(api.open, ''),
                destroy: whileActive(api.destroy, undefined),
                success: whileActive(api.success, done),
                info: whileActive(api.info, done),
                warning: whileActive(api.warning, done),
                error: whileActive(api.error, done),
            };
            const overlay = context.get(uiKey).registerOverlay({id: 'global-message', View: GlobalMessage});
            context.onDispose(overlay.dispose);
            context.onDispose(() => {
                active = false;
                globalMessage.destroy();
            });
            context.provide(globalMessageKey, service);
        },
    };
}
