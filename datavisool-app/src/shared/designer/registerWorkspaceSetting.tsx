/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy, Suspense, type ComponentType, type ReactNode} from 'react';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {PluginContext} from '@datavisool/sdk/plugin';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';

interface WorkspaceSetting {
    readonly id: string;
    readonly label: string;
    readonly order: number;
    readonly icon: ReactNode;
    load(): Promise<{default: ComponentType<{onClose(): void; canEdit(): boolean}>}>;
}

export function registerWorkspaceSetting(
    context: Pick<PluginContext, 'get' | 'onStop' | 'onDispose'>,
    {id, label, order, icon, load}: WorkspaceSetting,
) {
    const editorLayout = context.get(editorLayoutKey);
    let accepting = true;
    const canEdit = () => accepting;
    context.onStop({
        pause() { accepting = false; },
        cancel() { accepting = true; },
    });
    context.onDispose(() => { accepting = false; });

    const Dialog = lazy(load);
    context.onDispose(editorLayout.registerOverlay({
        id,
        group: 'workspace',
        View: ({onClose}) => <Suspense fallback={null}><Dialog onClose={onClose} canEdit={canEdit}/></Suspense>,
    }));
    const toggle = () => {
        if (!canEdit()) return;
        if (editorLayout.isOverlayOpen(id)) editorLayout.closeOverlay(id);
        else editorLayout.openOverlay(id);
    };
    context.onDispose(editorLayout.registerToolbarItem({
        id,
        group: 'settings',
        order,
        groupClassName: 'workspace-toolbar-settings',
        dividerClassName: 'workspace-toolbar-settings',
        View: function SettingButton() {
            const title = useDataVisoolUITranslate()(label);
            return <button type="button" className="workspace-icon-button" aria-label={title} title={title}
                           onClick={toggle}>{icon}</button>;
        },
    }));
    return toggle;
}
