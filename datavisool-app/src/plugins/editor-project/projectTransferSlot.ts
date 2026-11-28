/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {observable, runInAction} from 'mobx';
import type {EditorProjectTransfer, EditorProjectTransferRegistration} from '@datavisool/sdk/plugin/contracts/editorProject';

type RunTransfer<Request, Result> = (request: Request, controller: AbortController) => Promise<Result | undefined>;

export function createProjectTransferSlot<Request, Result = void>(name: string) {
    const current = observable.box<RunTransfer<Request, Result> | undefined>(undefined, {deep: false});

    return {
        read: () => current.get(),
        register(transfer: EditorProjectTransfer<Request, Result>): EditorProjectTransferRegistration {
            if (current.get()) throw new Error(`Project ${name} is already registered.`);
            const pending = new Map<AbortController, Promise<Result | undefined>>();
            let accepting = true;
            const run: RunTransfer<Request, Result> = (request, controller) => {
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
