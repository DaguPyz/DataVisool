/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement} from 'react';
import {IconExport} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {editorProjectKey} from '@datavisool/sdk/plugin/contracts/editorProject';
import {editorProjectActionsKey} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {globalModalKey} from '@datavisool/sdk/plugin/contracts/globalModal';

/** 收集项目依赖、校验导出条件并下载项目包。 */
export function createEditorProjectExportPlugin(): Plugin {
    return {
        id: 'editor-project-export',
        name: '项目导出',
        description: '在编辑器中将项目导出为本地文件。',
        logo: {type: 'icon', name: 'IconExport'},
        category: 'editor',
        version: '0.1.0',
        requires: [editorProjectKey, backendRequestKey, globalMessageKey, globalModalKey, editorProjectActionsKey],
        provides: [],
        activate(context) {
            const editorProject = context.get(editorProjectKey);
            const backendRequest = context.get(backendRequestKey);
            const globalMessage = context.get(globalMessageKey);
            const globalModal = context.get(globalModalKey);
            const editorProjectActions = context.get(editorProjectActionsKey);
            const registration = editorProject.registerExport(async (request, signal) => {
                const {exportProjectPackage} = await import('./exportProjectPackage.ts');
                if (!signal.aborted) await exportProjectPackage(globalModal, globalMessage, backendRequest, request, signal);
            });
            context.onStop(registration);
            context.onDispose(registration.dispose);
            context.onDispose(editorProjectActions.registerProjectMenuItem({
                id: 'project-export',
                label: '导出项目',
                order: -10,
                group: 'transfer',
                icon: createElement(IconExport, {size: 17}),
                isVisible: ({project}) => project.hasOperation('export'),
                onSelect: ({project}) => project.exportProject(),
            }));
        },
    };
}
