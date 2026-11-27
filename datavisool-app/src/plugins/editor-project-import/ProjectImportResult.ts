/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';
import type {GlobalModalService} from '@datavisool/sdk/plugin/contracts/globalModal';
import {LocalizedText} from '@/i18n/LocalizedText.tsx';
import {createElement} from 'react';

const liveText = (source: string) => createElement(LocalizedText, {source});

export async function showProjectImportSuccess(globalModal: GlobalModalService, globalMessage: GlobalMessageService, notice: string, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) return;
    if (notice) {
        await new Promise<void>(resolve => {
            let key: string | undefined;
            const close = () => { if (key !== undefined) globalModal.destroy(key); };
            key = globalModal.warning({
                title: liveText('项目导入完成'), content: liveText(notice), okText: liveText('重新加载'),
                closable: false, maskClosable: false, keyboard: false,
                onOk: () => { if (!signal?.aborted) location.reload(); },
                afterClose: () => {
                    signal?.removeEventListener('abort', close);
                    resolve();
                },
            });
            signal?.addEventListener('abort', close, {once: true});
        });
        return;
    }
    await globalMessage.success(liveText('项目数据导入成功, 将重新加载页面！'), 1);
    if (!signal?.aborted) location.reload();
}
