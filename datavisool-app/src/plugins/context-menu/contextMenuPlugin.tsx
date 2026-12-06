/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import {contextMenuKey, type ContextMenuWrapperProps} from '@datavisool/sdk/plugin/contracts/contextMenu';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';
import {ContextMenuWrapper} from './ContextMenuWrapper.tsx';
import {createContextMenuScope, createMenuCoordinator} from './menuCoordinator.ts';

export function createContextMenuPlugin(): Plugin {
    return {
        id: 'context-menu',
        name: '右键菜单',
        description: '为应用提供可配置的右键菜单。',
        logo: {type: 'icon', name: 'IconPointer'},
        category: 'system',
        version: '0.1.0',
        requires: [globalMessageKey, i18nKey],
        provides: [contextMenuKey],
        activate(context) {
            const globalMessage = context.get(globalMessageKey);
            const i18n = context.get(i18nKey);
            const coordinator = createMenuCoordinator();
            const reportError = (error: unknown) => {
                if (error instanceof Error && error.name === 'AbortError') return;
                console.error('右键菜单操作失败', error);
                void globalMessage.error(i18n.translate('操作失败，请重试。'));
            };
            context.provide(contextMenuKey, {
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
