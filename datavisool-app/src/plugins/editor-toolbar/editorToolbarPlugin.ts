/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy, useContext} from 'react';
import {observer} from 'mobx-react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {editorToolbarKey} from '@datavisool/sdk/plugin/contracts/editorToolbar';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {EditorProjectContext} from '@/shared/designer/EditorProjectContext.ts';

/** 接收功能插件提供的按钮，并在编辑器布局中显示工具栏。 */
export function createEditorToolbarPlugin(): Plugin {
    return {
        id: 'editor-toolbar',
        version: '0.1.0',
        requires: [editorLayoutKey],
        provides: [editorToolbarKey],
        activate(context) {
            const editorLayout = context.get(editorLayoutKey);
            let accepting = true;
            context.onStop({
                pause() { accepting = false; },
                cancel() { accepting = true; },
            });
            context.onDispose(() => { accepting = false; });

            context.provide(editorToolbarKey, {
                registerButton(button) {
                    if (!accepting) throw new Error('The editor toolbar is stopping.');
                    const {id, group, order, position, label, icon, shortcut} = button;
                    const groupClassName = `workspace-toolbar-${group === 'scene' ? 'secondary' : group}`;
                    return editorLayout.registerToolbarItem({
                        id,
                        group,
                        order,
                        position,
                        groupClassName,
                        dividerClassName: group === 'history' ? `${groupClassName}-divider` : groupClassName,
                        View: observer(function ToolbarIconButton() {
                            const translate = useDataVisoolUITranslate();
                            const buttonContext = {project: useContext(EditorProjectContext)};
                            if (button.isVisible?.() === false) return null;
                            const title = button.title ?? label;
                            const pressed = button.isPressed?.();
                            const hint = shortcut && (editorLayout.readShortcutHint(shortcut)?.join(' + ') || '已禁用');
                            return createElement('button', {
                                type: 'button',
                                className: pressed ? 'workspace-icon-button is-active' : 'workspace-icon-button',
                                'aria-label': translate(label),
                                'aria-pressed': pressed,
                                disabled: button.isDisabled?.(buttonContext),
                                title: hint ? translate(title, {shortcut: translate(hint)}) : translate(title),
                                onClick: () => button.onClick(buttonContext),
                            }, icon);
                        }),
                    });
                },
            });

            const View = lazy(() => import('./WorkspaceToolbar.tsx'));
            context.onDispose(editorLayout.registerView('toolbar', View, {
                pluginId: this.id, priority: 0, variant: 'standard',
            }));
        },
    };
}
