/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy, type ComponentType, type ReactNode} from 'react';
import type {PluginContext} from '@datavisool/sdk/plugin';
import {editorShellKey} from '@datavisool/sdk/plugin/contracts/editorShell';
import type {EditorToolbarService} from '@datavisool/sdk/plugin/contracts/editorToolbar';
import {createProjectDialog} from './createProjectDialog.tsx';

interface WorkspaceSetting {
    readonly id: string;
    readonly label: string;
    readonly order: number;
    readonly icon: ReactNode;
    load(): Promise<{default: ComponentType<{onClose(): void; canEdit(): boolean}>}>;
}

export function registerWorkspaceSetting(
    context: Pick<PluginContext, 'get' | 'onStop' | 'onDispose'>,
    toolbar: EditorToolbarService | undefined,
    {id, label, order, icon, load}: WorkspaceSetting,
) {
    let accepting = true;
    const canEdit = () => accepting;
    context.onStop({
        pause() { accepting = false; },
        cancel() { accepting = true; },
    });
    context.onDispose(() => { accepting = false; });

    const Dialog = lazy(load);
    const {View, toggle} = createProjectDialog(({onClose}) => <Dialog onClose={onClose} canEdit={canEdit}/>, canEdit);
    context.onDispose(context.get(editorShellKey).registerProjectView({id, View}));
    if (toolbar) context.onDispose(toolbar.registerButton({
        id,
        group: 'settings',
        order,
        label,
        icon,
        onClick: toggle,
    }));
    return toggle;
}
