/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconRuler} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorShellKey} from '@datavisool/sdk/plugin/contracts/editorShell';
import {editorShortcutsKey, SHORTCUT_ACTION_IDS} from '@datavisool/sdk/plugin/contracts/editorShortcuts';
import {editorToolbarKey} from '@datavisool/sdk/plugin/contracts/editorToolbar';
import {registerWorkspaceSetting} from '@/shared/designer/registerWorkspaceSetting.tsx';

export function createEditorCanvasSettingsPlugin(): Plugin {
    return {
        id: 'editor-canvas-settings',
        version: '0.1.0',
        requires: [editorShellKey],
        optionalRequires: [editorShortcutsKey, editorToolbarKey],
        provides: [],
        activate(context) {
            const toolbar = context.getOptional(editorToolbarKey);
            const toggle = registerWorkspaceSetting(context, toolbar, {
                id: 'project.canvas',
                label: '画布设置',
                order: 40,
                icon: <IconRuler size={19}/>,
                load: () => import('./CanvasHdConfigImpl.tsx'),
            });
            const shortcuts = context.getOptional(editorShortcutsKey);
            if (shortcuts) context.onDispose(shortcuts.registerHandler(SHORTCUT_ACTION_IDS.TOGGLE_CANVAS_PANEL, toggle));
        },
    };
}
