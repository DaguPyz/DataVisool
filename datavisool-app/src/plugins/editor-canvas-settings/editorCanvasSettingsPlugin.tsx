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
        name: '画布设置',
        description: '在编辑器中配置画布尺寸、背景等属性。',
        logo: {type: 'icon', name: 'IconRuler'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorShellKey],
        runtimeRequires: [editorShortcutsKey, editorToolbarKey],
        provides: [],
        activate(context) {
            const toggle = registerWorkspaceSetting(context, {
                id: 'project.canvas',
                label: '画布设置',
                order: 40,
                icon: <IconRuler size={19}/>,
                load: () => import('./CanvasHdConfigImpl.tsx'),
            });
            context.onRuntimeService(editorShortcutsKey, shortcuts => shortcuts.registerHandler(SHORTCUT_ACTION_IDS.TOGGLE_CANVAS_PANEL, toggle));
        },
    };
}
