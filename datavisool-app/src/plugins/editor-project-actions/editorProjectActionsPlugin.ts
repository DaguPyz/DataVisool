/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, lazy} from 'react';
import {observable, runInAction, type ObservableMap} from 'mobx';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {editorProjectActionsKey, type EditorProjectHeaderAction, type EditorProjectMenuItem} from '@datavisool/sdk/plugin/contracts/editorProjectActions';

/** 显示项目保存状态、预览和已登记的项目操作。 */
export function createEditorProjectActionsPlugin(): Plugin {
    return {
        id: 'editor-project-actions',
        name: '项目操作',
        description: '汇集项目菜单和顶部操作入口，供保存、预览等功能接入。',
        logo: {type: 'icon', name: 'IconEllipsis'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorLayoutKey],
        provides: [editorProjectActionsKey],
        activate(context) {
            const menuItems = observable.map<string, EditorProjectMenuItem>(undefined, {deep: false});
            const headerActions = observable.map<string, EditorProjectHeaderAction>(undefined, {deep: false});
            const readMenuItems = () => [...menuItems.values()].sort((a, b) => a.order - b.order);
            const readHeaderActions = () => [...headerActions.values()].sort((a, b) => a.order - b.order);
            let active = true;
            const register = <Item extends {readonly id: string}>(items: ObservableMap<string, Item>, kind: string, item: Item) => {
                if (!active) throw new Error('The project actions plugin has stopped.');
                if (items.has(item.id)) throw new Error(`Editor project ${kind} '${item.id}' is already registered.`);
                runInAction(() => items.set(item.id, item));
                return () => runInAction(() => {
                    if (items.get(item.id) === item) items.delete(item.id);
                });
            };
            context.provide(editorProjectActionsKey, {
                registerProjectMenuItem: item => register(menuItems, 'menu item', item),
                registerProjectHeaderAction: action => register(headerActions, 'header action', action),
            }, {registerProjectMenuItem: 'cleanup', registerProjectHeaderAction: 'cleanup'});
            context.onDispose(() => {
                active = false;
                runInAction(() => {
                    menuItems.clear();
                    headerActions.clear();
                });
            });
            const View = lazy(async () => {
                const {default: ProjectHeaderActions} = await import('./ProjectHeaderActions.tsx');
                return {default: () => createElement(ProjectHeaderActions, {readMenuItems, readHeaderActions})};
            });
            context.onDispose(context.get(editorLayoutKey).registerView('projectActions', View, this.id));
        },
    };
}
