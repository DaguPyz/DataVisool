/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ReactNode} from 'react';
import {GlobalMessage, globalMessage} from '@datavisool/ui';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';
import type {} from '@datavisool/sdk/plugin/contracts/ui';
import {GlobalMessageContext} from '@/shared/feedback/GlobalMessageContext.ts';
import {bindRequestMessages} from '@/api/requestMessages.ts';

/**
 * 挂载全局消息，提供短提示和可主动关闭的进度提示，停用时清理消息。
 * @pluginDocs
 */
export function createGlobalMessagePlugin(): Plugin {
    return {
        id: 'global-message',
        version: '0.1.0',
        requires: ['ui'],
        provides: ['globalMessage'],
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
            const overlay = context.ui.registerOverlay({id: 'global-message', View: GlobalMessage});
            context.onDispose(overlay.dispose);
            const provider = context.ui.registerProvider({
                id: 'global-message',
                Provider: ({children}: {children: ReactNode}) => (
                    <GlobalMessageContext.Provider value={service}>{children}</GlobalMessageContext.Provider>
                ),
            });
            context.onDispose(provider.dispose);
            context.onDispose(() => {
                active = false;
                globalMessage.destroy();
            });
            context.onDispose(bindRequestMessages(service));
            context.provide('globalMessage', service);
        },
    };
}
