/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {GlobalModalOptions, GlobalModalService} from '@datavisool/sdk/plugin/contracts/globalModal';

export function confirmUntilAborted<T>(
    globalModal: GlobalModalService,
    signal: AbortSignal,
    cancelled: T,
    createConfig: (finish: (result: T) => void) => GlobalModalOptions,
): Promise<T> {
    if (signal.aborted) return Promise.resolve(cancelled);
    return new Promise<T>(resolve => {
        let key: string | undefined;
        const abort = () => {
            if (key !== undefined) globalModal.destroy(key);
            finish(cancelled);
        };
        const finish = (result: T) => {
            signal.removeEventListener('abort', abort);
            resolve(result);
        };
        key = globalModal.confirm({
            ...createConfig(finish),
            afterClose: () => finish(cancelled),
        });
        if (signal.aborted) abort();
        else signal.addEventListener('abort', abort, {once: true});
    });
}
