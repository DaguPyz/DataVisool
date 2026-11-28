/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement} from 'react';
import {AfferentFour} from '@icon-park/react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {} from '@datavisool/sdk/plugin/contracts/editorProject';
import type {} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import type {} from '@datavisool/sdk/plugin/contracts/globalMessage';
import type {} from '@datavisool/sdk/plugin/contracts/globalModal';

function selectProjectPackage(signal: AbortSignal): Promise<File | undefined> {
    if (signal.aborted) return Promise.resolve(undefined);
    return new Promise<File | undefined>((resolve, reject) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.zip';
        const cleanup = () => {
            input.onchange = null;
            input.oncancel = null;
            signal.removeEventListener('abort', cancel);
        };
        const finish = (file?: File) => {
            cleanup();
            resolve(file);
        };
        const cancel = () => finish();
        input.onchange = () => finish(input.files?.[0]);
        input.oncancel = cancel;
        signal.addEventListener('abort', cancel, {once: true});
        try {
            input.click();
        } catch (error) {
            cleanup();
            reject(error);
        }
    });
}

/** 选择项目包和口令、上传并提示导入结果。 */
export function createEditorProjectImportPlugin(): Plugin {
    return {
        id: 'editor-project-import',
        version: '0.1.0',
        requires: ['editorProject', 'backendRequest', 'globalMessage', 'globalModal', 'editorProjectActions'],
        provides: [],
        activate(context) {
            const {editorProject, backendRequest, globalMessage, globalModal, editorProjectActions} = context;
            const registration = editorProject.registerImport(async (request, signal) => {
                const file = await selectProjectPackage(signal);
                if (!file || signal.aborted) return;
                const {importProjectPackage} = await import('./importProjectPackage.ts');
                if (!signal.aborted) await importProjectPackage(globalModal, globalMessage, backendRequest, request, file, signal);
            });
            context.onStop(registration);
            context.onDispose(registration.dispose);
            context.onDispose(editorProjectActions.registerProjectMenuItem({
                id: 'project-import',
                label: '导入项目',
                order: -20,
                group: 'transfer',
                icon: createElement(AfferentFour, {theme: 'outline', size: 17}),
                isVisible: ({project}) => project.hasOperation('import'),
                onSelect: ({project}) => project.importProject(),
            }));
        },
    };
}
