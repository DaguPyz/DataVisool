/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {GlobalModalOptions, GlobalModalService} from '@datavisool/sdk/plugin/contracts/globalModal';

export function confirmUntilAborted<T>(
    globalModal: Pick<GlobalModalService, 'confirm' | 'destroy'>,
    signal: AbortSignal,
    cancelled: T,
    createConfig: (finish: (result: T) => void) => GlobalModalOptions,
): Promise<T> {
    if (signal.aborted) return Promise.resolve(cancelled);
    return new Promise<T>(resolve => {
        let key: string | undefined;
        let settled = false;
        const abort = () => {
            try {
                if (key !== undefined) globalModal.destroy(key);
            } finally {
                finish(cancelled);
            }
        };
        const finish = (result: T) => {
            if (settled) return;
            settled = true;
            signal.removeEventListener('abort', abort);
            resolve(result);
        };
        key = globalModal.confirm({
            ...createConfig(finish),
            afterClose: () => finish(cancelled),
        });
        if (settled) return;
        if (signal.aborted) abort();
        else signal.addEventListener('abort', abort, {once: true});
    });
}
