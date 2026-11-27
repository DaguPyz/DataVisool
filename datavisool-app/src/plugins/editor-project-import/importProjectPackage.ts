/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement} from 'react';
import {Input} from '@datavisool/ui';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {EditorProjectImportRequest} from '@datavisool/sdk/plugin/contracts/editorProject';
import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';
import type {GlobalModalService} from '@datavisool/sdk/plugin/contracts/globalModal';
import {LocalizedText} from '@/i18n/LocalizedText.tsx';
import {confirmUntilAborted} from '@/shared/feedback/confirmUntilAborted.ts';
import {showProjectImportSuccess} from './ProjectImportResult.ts';

const liveText = (source: string) => createElement(LocalizedText, {source});

const requestImportSecretPassphrase = (globalModal: GlobalModalService, signal: AbortSignal) => {
    return confirmUntilAborted<string | null>(globalModal, signal, null, finish => {
        let secretPassphrase = '';
        return {
            title: liveText('导入项目'),
            okText: liveText('开始导入'),
            cancelText: liveText('取消'),
            icon: null,
            content: createElement(() => {
                const uiTranslate = useDataVisoolUITranslate();
                return createElement('div', {style: {marginTop: '16px'}}, [
                    createElement('label', {
                        key: 'secretPassphrase',
                        style: {display: 'grid', gap: '8px', marginBottom: '12px'}
                    }, [
                        createElement('span', {key: 'label'}, liveText('导入口令（选填）')),
                        createElement(Input, {
                            key: 'input',
                            type: 'password',
                            placeholder: uiTranslate('若项目包已加密或包含加密数据源，请输入导入口令'),
                            autoComplete: 'new-password',
                            onChange: (value: string) => {
                                secretPassphrase = value;
                            },
                        })
                    ]),
                    createElement('div', {
                        key: 'hint',
                        style: {color: 'rgba(255,255,255,0.65)', lineHeight: '22px'}
                    }, liveText('明文包可直接留空；若项目包已加密或包含加密数据源，则需要填写正确的导入口令。'))
                ]);
            }),
            onOk: async () => {
                finish(secretPassphrase.trim());
                return true;
            },
        };
    });
}

export async function importProjectPackage(
    globalModal: GlobalModalService,
    globalMessage: GlobalMessageService,
    backendRequest: BackendRequestService,
    {projectId, enqueue, markImported}: EditorProjectImportRequest,
    file: File,
    signal: AbortSignal,
) {
    const secretPassphrase = await requestImportSecretPassphrase(globalModal, signal);
    if (secretPassphrase === null || signal.aborted) return;

    const formData = new FormData();
    formData.append('file', file);
    formData.append('projectId', projectId);
    formData.append('secretPassphrase', secretPassphrase);
    let importNotice = '';
    const imported = await enqueue(async () => {
        if (signal.aborted) return;
        // The server may apply the import after the dialog closes. Wait for its result before releasing queued saves.
        const applied = await backendRequest.upload<boolean>('/api/import/importProject', formData, {
            loadingText: '正在导入项目数据...',
            onSuccess: response => {
                if (response.msg !== '操作成功') importNotice = response.msg || '';
            },
        });
        if (applied) markImported();
        return applied;
    });
    if (imported && !signal.aborted) await showProjectImportSuccess(globalModal, globalMessage, importNotice, signal);
}
