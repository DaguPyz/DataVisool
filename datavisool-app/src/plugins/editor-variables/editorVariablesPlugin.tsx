/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorLayoutKey} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {designerRuntimeKey} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import {IconBraces} from '@datavisool/icons';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {globalModalKey} from '@datavisool/sdk/plugin/contracts/globalModal';
import {dataSourcesKey} from '@datavisool/sdk/plugin/contracts/dataSources';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';

export function createEditorVariablesPlugin(): Plugin {
    return {
        id: 'editor-variables',
        name: '全局变量',
        description: '在编辑器中查看和配置项目的全局变量。',
        logo: {type: 'icon', name: 'IconBraces'},
        category: 'editor',
        version: '0.1.0',
        requires: [globalMessageKey, globalModalKey, designerRuntimeKey, dataSourcesKey, editorLayoutKey, i18nKey],
        provides: [],
        activate(context) {
            let active = true;
            let accepting = true;
            const pendingTasks = new Set<Promise<unknown>>();
            const trackTask = <T,>(task: Promise<T>) => {
                pendingTasks.add(task);
                const remove = () => pendingTasks.delete(task);
                void task.then(remove, remove);
                return task;
            };
            const canEdit = () => active && accepting;
            context.onStop({
                pause() { accepting = false; },
                async prepare() { await Promise.allSettled([...pendingTasks]); },
                cancel() { if (active) accepting = true; },
            });
            context.onDispose(() => { active = false; accepting = false; });
            context.onDispose(context.get(editorLayoutKey).registerDockPanel({
                id: 'global-variable', label: '全局变量', icon: <IconBraces size={20}/>, order: 50,
                Panel: lazy(async () => {
                    const {default: GlobalVariableList} = await import('./GlobalVariableList.tsx');
                    return {default: props => <GlobalVariableList {...props} canEdit={canEdit} trackTask={trackTask} globalModal={context.get(globalModalKey)}/>};
                }),
            }));
        },
    };
}
