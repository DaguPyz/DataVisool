/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy, useLayoutEffect, useRef, useState} from 'react';
import {IconSwatches} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorShellKey} from '@datavisool/sdk/plugin/contracts/editorShell';
import {editorShortcutsKey, SHORTCUT_ACTION_IDS} from '@datavisool/sdk/plugin/contracts/editorShortcuts';
import {editorToolbarKey} from '@datavisool/sdk/plugin/contracts/editorToolbar';

const ThemeDialog = lazy(() => import('./ThemeHdItemImpl.tsx'));

export function createEditorThemeSettingsPlugin(): Plugin {
    return {
        id: 'editor-theme-settings',
        version: '0.1.0',
        requires: [editorShellKey],
        optionalRequires: [editorShortcutsKey, editorToolbarKey],
        provides: [],
        activate(context) {
            const id = 'project.theme';
            let accepting = true;
            let toggleCurrentProject: (() => void) | undefined;
            const canEdit = () => accepting;
            context.onStop({
                pause() { accepting = false; },
                cancel() { accepting = true; },
            });
            context.onDispose(() => { accepting = false; });

            function ThemeProjectView() {
                const [openInstance, setOpenInstance] = useState<number>();
                const nextInstance = useRef(0);

                useLayoutEffect(() => {
                    const toggleDialog = () => {
                        const instance = ++nextInstance.current;
                        setOpenInstance(open => open === undefined ? instance : undefined);
                    };
                    toggleCurrentProject = toggleDialog;
                    return () => {
                        if (toggleCurrentProject === toggleDialog) toggleCurrentProject = undefined;
                    };
                }, []);

                if (openInstance === undefined) return null;
                const close = () => setOpenInstance(open => open === openInstance ? undefined : open);
                return <ThemeDialog key={openInstance} onClose={close} canEdit={canEdit}/>;
            }

            context.onDispose(context.get(editorShellKey).registerProjectView({id, View: ThemeProjectView}));
            const toggle = () => {
                if (canEdit()) toggleCurrentProject?.();
            };
            const toolbar = context.getOptional(editorToolbarKey);
            if (toolbar) context.onDispose(toolbar.registerButton({
                id,
                group: 'settings',
                label: '主题设置',
                order: 41,
                icon: <IconSwatches size={19}/>,
                onClick: toggle,
            }));
            const shortcuts = context.getOptional(editorShortcutsKey);
            if (shortcuts) context.onDispose(shortcuts.registerHandler(SHORTCUT_ACTION_IDS.TOGGLE_THEME_PANEL, toggle));
        },
    };
}
