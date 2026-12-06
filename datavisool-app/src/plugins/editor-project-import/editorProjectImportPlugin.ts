/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement} from 'react';
import {IconImport} from '@datavisool/icons';
import type {Plugin} from '@datavisool/sdk/plugin';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {editorProjectKey} from '@datavisool/sdk/plugin/contracts/editorProject';
import {editorProjectActionsKey} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {globalModalKey} from '@datavisool/sdk/plugin/contracts/globalModal';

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
        name: '项目导入',
        description: '在编辑器中导入本地项目文件。',
        logo: {type: 'icon', name: 'IconImport'},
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
                icon: createElement(IconImport, {size: 17}),
                isVisible: ({project}) => project.hasOperation('import'),
                onSelect: ({project}) => project.importProject(),
            }));
        },
    };
}
