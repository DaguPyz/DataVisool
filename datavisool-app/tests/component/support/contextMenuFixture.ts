/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {PluginContext} from '@datavisool/sdk/plugin';
import {withServiceLookup} from './pluginContextFixture.ts';
import type {ContextMenuService} from '@datavisool/sdk/plugin/contracts/contextMenu';
import {createContextMenuPlugin} from '@/plugins/context-menu/contextMenuPlugin.tsx';
import {createI18nPlugin} from '@/plugins/i18n/i18nPlugin.ts';
import {Visloom} from '@/visloom/index.ts';
import {initContext} from '@/visloom/applicationContext.ts';
import {identityI18n} from './i18nFixture.ts';

export function createContextMenuFixture() {
    let service: ContextMenuService | undefined;
    createContextMenuPlugin().activate(withServiceLookup({
        globalMessage: {error: async () => undefined},
        i18n: identityI18n,
        provide: (_: string, value: ContextMenuService) => { service = value; },
        onStop: () => undefined,
        onDispose: () => undefined,
    }) as unknown as PluginContext);
    if (!service) throw new Error('Context menu service was not provided.');
    return service;
}

export async function startCanvasContextMenuFixture(): Promise<Visloom> {
    const runtime = new Visloom();
    await runtime.start([
        createI18nPlugin(),
        {
            id: 'fixture-context-menu', version: '0.1.0', requires: [], provides: ['contextMenu'],
            activate(context) { context.provide('contextMenu', createContextMenuFixture()); },
        },
    ]);
    initContext(runtime.context);
    return runtime;
}
