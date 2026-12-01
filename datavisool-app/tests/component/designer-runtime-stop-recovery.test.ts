/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {afterEach, describe, expect, it, vi} from 'vitest';
import type {Plugin} from '@datavisool/sdk/plugin';

vi.hoisted(() => {
    if (!URL.createObjectURL) Object.defineProperty(URL, 'createObjectURL', {value: () => 'blob:test', configurable: true});
    if (!globalThis.Worker) Object.defineProperty(globalThis, 'Worker', {value: class {
        addEventListener() {}
        removeEventListener() {}
        postMessage() {}
        terminate() {}
    }, configurable: true});
});

import {createProjectLoadingPlugin} from '@/plugins/project-loading/projectLoadingPlugin.ts';
import {createEditProjectLoaderPlugin} from '@/plugins/edit-project-loader/editProjectLoaderPlugin.ts';
import DesignerProjectView from '@/plugins/designer-runtime/internal/designer/loader/DesignerProjectView.ts';
import {createDataSourcePlugin} from '@/plugins/data-source/dataSourcePlugin.tsx';
import {createDesignerRuntimePlugin} from '@/plugins/designer-runtime/designerRuntimePlugin.ts';
import {createBlueprintRuntimePlugin} from '@/plugins/blueprint-runtime/blueprintRuntimePlugin.ts';
import {PluginLifecycleError, Visloom} from '@/visloom/index.ts';
import {fixtureGlobalMessage} from './support/globalMessageFixture.tsx';

vi.mock('@/plugins/project-loading/builtinProjectComponents.ts', () => ({builtinProjectComponents: []}));

describe('designer runtime stop rollback', () => {
    const originalEnvironmentDescriptor = Object.getOwnPropertyDescriptor(window, 'DATAVISOOL_ENV');

    afterEach(() => {
        vi.restoreAllMocks();
        if (originalEnvironmentDescriptor)
            Object.defineProperty(window, 'DATAVISOOL_ENV', originalEnvironmentDescriptor);
        else
            Reflect.deleteProperty(window, 'DATAVISOOL_ENV');
    });

    it('keeps the loaded editing scene when a later plugin withdraw rejects stop', async () => {
        const install = vi.spyOn(DesignerProjectView.prototype, 'installProject');

        let failWithdraw = true;
        const withdrawFailure = new Error('later plugin withdraw failed');
        const blocker: Plugin = {
            id: 'late-withdraw-blocker',
            version: '0.1.0',
            requires: [],
            provides: ['backendRequest', 'globalMessage'],
            activate(context) {
                context.provide('backendRequest', {get: async (path: string) => path.startsWith('/api/project/getProjectData/')
                    ? {id: path.split('/').at(-1), name: 'preserved project', dataJson: '{}'}
                    : []} as never);
                context.provide('globalMessage', fixtureGlobalMessage);
                context.onStop({
                    withdraw() {
                        if (failWithdraw) {
                            failWithdraw = false;
                            throw withdrawFailure;
                        }
                    },
                });
            },
        };

        const runtime = new Visloom();
        let started = false;
        try {
            // Reverse stop order prepares the runtime before the later blocker fails.
            await runtime.start([blocker, createBlueprintRuntimePlugin(), createDataSourcePlugin(), createDesignerRuntimePlugin(),
                createProjectLoadingPlugin(), createEditProjectLoaderPlugin()]);
            started = true;
            const service = runtime.get('designerRuntime');
            const createSession = await runtime.get('editProjectLoader').prepare();
            const session = createSession();
            await session.load('project-before-stop');
            expect(install).toHaveBeenCalledOnce();
            expect(session.getSnapshot()?.id).toBe('project-before-stop');
            expect(service.readEditingScene()?.isActive()).toBe(true);

            const stop = runtime.stop();
            await expect(stop).rejects.toBeInstanceOf(PluginLifecycleError);
            // The lifecycle wrapper preserves the failing hook's original error as `cause`.
            await expect(stop).rejects.toMatchObject({
                pluginId: 'late-withdraw-blocker',
                phase: 'withdraw',
                cause: withdrawFailure,
            });

            expect(runtime.get('designerRuntime')).toBe(service);
            expect(session.getSnapshot()?.id).toBe('project-before-stop');
            expect(service.readEditingScene()?.isActive()).toBe(true);

            await runtime.stop();
            started = false;
        } finally {
            if (started) {
                try { await runtime.stop(); } catch { /* Preserve the assertion failure. */ }
            }
        }
    });
});
