/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconSwatches} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {editorShortcutsKey, SHORTCUT_ACTION_IDS} from '@datavisool/sdk/plugin/contracts/editorShortcuts';
import {registerWorkspaceSetting} from '@/shared/designer/registerWorkspaceSetting.tsx';

export function createEditorThemeSettingsPlugin(): Plugin {
    return {
        id: 'editor-theme-settings',
        version: '0.1.0',
        requires: [editorLayoutKey],
        optionalRequires: [editorShortcutsKey],
        provides: [],
        activate(context) {
            const toggle = registerWorkspaceSetting(context, {
                id: 'project.theme',
                label: '主题设置',
                order: 41,
                icon: <IconSwatches size={19}/>,
                load: () => import('./ThemeHdItemImpl.tsx'),
            });
            const shortcuts = context.getOptional(editorShortcutsKey);
            if (shortcuts) context.onDispose(shortcuts.registerHandler(SHORTCUT_ACTION_IDS.TOGGLE_THEME_PANEL, toggle));
        },
    };
}
