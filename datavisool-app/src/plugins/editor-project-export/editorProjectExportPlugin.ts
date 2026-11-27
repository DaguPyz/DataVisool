/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {} from '@datavisool/sdk/plugin/contracts/editorProject';
import type {} from '@datavisool/sdk/plugin/contracts/globalMessage';
import type {} from '@datavisool/sdk/plugin/contracts/globalModal';

/** 收集项目依赖、校验导出条件并下载项目包。 */
export function createEditorProjectExportPlugin(): Plugin {
    return {
        id: 'editor-project-export',
        version: '0.1.0',
        requires: ['editorProject', 'backendRequest', 'globalMessage', 'globalModal'],
        provides: [],
        activate(context) {
            const {editorProject, backendRequest, globalMessage, globalModal} = context;
            const registration = editorProject.registerExport(async (request, signal) => {
                const {exportProjectPackage} = await import('./exportProjectPackage.ts');
                if (!signal.aborted) await exportProjectPackage(globalModal, globalMessage, backendRequest, request, signal);
            });
            context.onStop(registration);
            context.onDispose(registration.dispose);
        },
    };
}
