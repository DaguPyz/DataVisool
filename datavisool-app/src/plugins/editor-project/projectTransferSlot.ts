/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {observable, runInAction} from 'mobx';
import type {EditorProjectTransfer, EditorProjectTransferRegistration} from '@datavisool/sdk/plugin/contracts/editorProject';

type RunTransfer<Request> = (request: Request, controller: AbortController) => Promise<void>;

export function createProjectTransferSlot<Request>(name: string) {
    const current = observable.box<RunTransfer<Request> | undefined>(undefined, {deep: false});

    return {
        read: () => current.get(),
        register(transfer: EditorProjectTransfer<Request>): EditorProjectTransferRegistration {
            if (current.get()) throw new Error(`Project ${name} is already registered.`);
            const pending = new Map<AbortController, Promise<void>>();
            let accepting = true;
            const run: RunTransfer<Request> = (request, controller) => {
                const task = Promise.resolve().then(() => {
                    if (accepting && !controller.signal.aborted) return transfer(request, controller.signal);
                });
                pending.set(controller, task);
                const done = () => { pending.delete(controller); };
                void task.then(done, done);
                return task;
            };
            const pause = () => {
                accepting = false;
                for (const controller of pending.keys()) controller.abort();
            };
            runInAction(() => current.set(run));
            return {
                pause,
                async prepare() { await Promise.allSettled(pending.values()); },
                cancel() { accepting = current.get() === run; },
                dispose() {
                    pause();
                    if (current.get() === run) runInAction(() => current.set(undefined));
                },
            };
        },
    };
}
