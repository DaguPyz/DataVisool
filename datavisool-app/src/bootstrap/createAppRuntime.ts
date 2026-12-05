/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import {Visloom} from '../visloom/index.ts';
import {clearContext, initContext} from '../visloom/applicationContext.ts';
import {layoutKey} from '@datavisool/sdk/plugin/contracts/layout';
import {uiKey} from '@datavisool/sdk/plugin/contracts/ui';

export async function createAppRuntime(
    plugins: readonly Plugin[] | ((runtime: Visloom) => readonly Plugin[]),
    knownPlugins?: readonly Pick<Plugin, 'id' | 'provides'>[],
): Promise<Visloom> {
    const runtime = new Visloom();
    await runtime.start(typeof plugins === 'function' ? plugins(runtime) : plugins, knownPlugins);
    return runtime;
}

/** Prepare the activated application and roll back startup if preparation or mounting fails. */
export async function mountAppRuntime(runtime: Visloom, container: HTMLElement): Promise<void> {
    initContext(runtime.context);
    try {
        await runtime.get(layoutKey).prepareStartup();
        runtime.get(uiKey).mount(container);
    } catch (error) {
        try {
            await runtime.stop();
        } catch (cleanupError) {
            throw new AggregateError([error, cleanupError], 'DataVisool startup and rollback failed.');
        } finally {
            clearContext(runtime.context);
        }
        throw error;
    }
}
