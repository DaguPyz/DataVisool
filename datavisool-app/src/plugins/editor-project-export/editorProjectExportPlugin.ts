/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement} from 'react';
import {EfferentFour} from '@icon-park/react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {} from '@datavisool/sdk/plugin/contracts/editorProject';
import type {} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import type {} from '@datavisool/sdk/plugin/contracts/globalMessage';
import type {} from '@datavisool/sdk/plugin/contracts/globalModal';

/** 收集项目依赖、校验导出条件并下载项目包。 */
export function createEditorProjectExportPlugin(): Plugin {
    return {
        id: 'editor-project-export',
        version: '0.1.0',
        requires: ['editorProject', 'backendRequest', 'globalMessage', 'globalModal', 'editorProjectActions'],
        provides: [],
        activate(context) {
            const {editorProject, backendRequest, globalMessage, globalModal, editorProjectActions} = context;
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
                icon: createElement(EfferentFour, {theme: 'outline', size: 17}),
                isVisible: ({project}) => project.hasOperation('export'),
                onSelect: ({project}) => project.exportProject(),
            }));
        },
    };
}
