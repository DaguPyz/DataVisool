/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import type {ContextMenuWrapperProps} from '@datavisool/sdk/plugin/contracts/contextMenu';
import type {} from '@datavisool/sdk/plugin/contracts/globalMessage';
import type {} from '@datavisool/sdk/plugin/contracts/i18n';
import {ContextMenuWrapper} from './ContextMenuWrapper.tsx';
import {createContextMenuScope, createMenuCoordinator} from './menuCoordinator.ts';

export function createContextMenuPlugin(): Plugin {
    return {
        id: 'context-menu',
        version: '0.1.0',
        requires: ['globalMessage', 'i18n'],
        provides: ['contextMenu'],
        activate(context) {
            const {globalMessage, i18n} = context;
            const coordinator = createMenuCoordinator();
            const reportError = (error: unknown) => {
                if (error instanceof Error && error.name === 'AbortError') return;
                console.error('右键菜单操作失败', error);
                void globalMessage.error(i18n.translate('操作失败，请重试。'));
            };
            context.provide('contextMenu', {
                ContextMenuWrapper: <T,>(props: ContextMenuWrapperProps<T>) =>
                    <ContextMenuWrapper {...props} coordinator={coordinator} reportError={reportError}/>,
                createScope: () => createContextMenuScope(coordinator),
                closeAll: () => coordinator.closeAll(),
            });
            context.onStop({pause: coordinator.pause, cancel: coordinator.resume, withdraw: coordinator.pause});
            context.onDispose(coordinator.pause);
        },
    };
}
