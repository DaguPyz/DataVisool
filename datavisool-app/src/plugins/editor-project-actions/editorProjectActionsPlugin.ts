/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy} from 'react';
import {observable, runInAction} from 'mobx';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/editorShell';
import type {} from '@datavisool/sdk/plugin/contracts/editorCommands';
import type {EditorProjectMenuItem} from '@datavisool/sdk/plugin/contracts/editorProjectActions';

/** 显示项目保存状态、预览、发布和更多操作。 */
export function createEditorProjectActionsPlugin(): Plugin {
    return {
        id: 'editor-project-actions',
        version: '0.1.0',
        requires: ['editorShell', 'editorCommands'],
        provides: ['editorProjectActions'],
        activate(context) {
            const menuItems = observable.map<string, EditorProjectMenuItem>(undefined, {deep: false});
            const readMenuItems = () => [...menuItems.values()].sort((a, b) => a.order - b.order);
            let active = true;
            context.provide('editorProjectActions', {
                registerProjectMenuItem(item) {
                    if (!active) throw new Error('The project actions plugin has stopped.');
                    if (menuItems.has(item.id)) throw new Error(`Editor project menu item '${item.id}' is already registered.`);
                    runInAction(() => menuItems.set(item.id, item));
                    return () => runInAction(() => {
                        if (menuItems.get(item.id) === item) menuItems.delete(item.id);
                    });
                },
            });
            context.onDispose(() => {
                active = false;
                runInAction(() => menuItems.clear());
            });
            const View = lazy(async () => {
                const {default: ProjectHeaderActions} = await import('./ProjectHeaderActions.tsx');
                return {default: () => createElement(ProjectHeaderActions, {readMenuItems})};
            });
            context.onDispose(context.editorShell.registerView('projectActions', View, this.id));
        },
    };
}
