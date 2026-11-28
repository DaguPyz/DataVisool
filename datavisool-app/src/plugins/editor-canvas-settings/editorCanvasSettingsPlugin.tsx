/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {Ruler} from '@icon-park/react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/editorShell';
import {SHORTCUT_ACTION_IDS} from '@datavisool/sdk/plugin/contracts/editorShortcuts';
import {registerWorkspaceSetting} from '@/shared/designer/registerWorkspaceSetting.tsx';

export function createEditorCanvasSettingsPlugin(): Plugin {
    return {
        id: 'editor-canvas-settings',
        version: '0.1.0',
        requires: ['editorShell'],
        optionalRequires: ['editorShortcuts'],
        provides: [],
        activate(context) {
            const toggle = registerWorkspaceSetting(context, {
                id: 'project.canvas',
                label: '画布设置',
                order: 40,
                icon: <Ruler theme="outline" size={19}/>,
                load: () => import('./CanvasHdConfigImpl.tsx'),
            });
            const shortcuts = context.getOptional('editorShortcuts');
            if (shortcuts) context.onDispose(shortcuts.registerHandler(SHORTCUT_ACTION_IDS.TOGGLE_CANVAS_PANEL, toggle));
        },
    };
}
