/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {describe, expect, it, vi} from 'vitest';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {DesignerProjectLoadOptions, ProjectLoadBinding, ProjectLoadTarget} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {DesignerMode} from '@datavisool/sdk/types';
import {Visloom} from '@/visloom/index.ts';
import {createProjectLoadingPlugin} from '@/plugins/project-loading/projectLoadingPlugin.ts';
import {createEditProjectLoaderPlugin} from '@/plugins/edit-project-loader/editProjectLoaderPlugin.ts';
import {createPreviewProjectLoaderPlugin} from '@/plugins/preview-project-loader/previewProjectLoaderPlugin.ts';
import {createReleaseProjectLoaderPlugin} from '@/plugins/release-project-loader/releaseProjectLoaderPlugin.ts';

function renderingHost() {
    const bindings = new Map<DesignerMode, ProjectLoadBinding>();
    const plugin: Plugin = {
        id: 'test-renderer', version: '0.1.0', requires: [], provides: ['designerProjectHost', 'backendRequest'],
        activate(context) {
            context.provide('backendRequest', {get: vi.fn(), post: vi.fn()} as never);
            context.provide('designerProjectHost', {
                async prepare(binding) {
                    bindings.set(binding.mode, binding);
                    return () => { throw new Error('This fixture only prepares the renderer'); };
                },
            });
        },
    };
    return {plugin, bindings};
}

describe('shared project loading plugin', () => {
    it('requires the framework for all three scenes and accepts a separate rendering host', async () => {
        const {plugin: host, bindings} = renderingHost();
        const scenes = [createEditProjectLoaderPlugin(), createPreviewProjectLoaderPlugin(), createReleaseProjectLoaderPlugin()];
        for (const scene of scenes) {
            await expect(new Visloom().start([scene, host])).rejects.toThrow("requires service 'projectLoading'");
        }

        const app = new Visloom();
        await app.start([...scenes, createProjectLoadingPlugin(), host]);
        try {
            await app.get('editProjectLoader').prepare();
            await app.get('previewProjectLoader').prepare();
            await app.get('releaseProjectLoader').prepare();
            expect([...bindings.keys()]).toEqual([DesignerMode.EDIT, DesignerMode.PREVIEW, DesignerMode.RELEASE]);
            await expect(app.stopPlugin('project-loading')).rejects.toThrow('required by plugins');
            for (const scene of scenes) await app.stopPlugin(scene.id);
            const loading = app.get('projectLoading');
            await app.stopPlugin('project-loading');
            expect(app.get('designerProjectHost')).toBeDefined();
            await expect(loading.prepare(DesignerMode.PREVIEW)).rejects.toMatchObject({name: 'AbortError'});
        } finally {
            await app.stop();
        }
    });

    it('cancels an embedded load when the framework stops before the canvas unmounts', async () => {
        const {plugin: host, bindings} = renderingHost();
        const app = new Visloom();
        await app.start([createProjectLoadingPlugin(), host]);
        let finish!: () => void;
        let requestSignal: AbortSignal | undefined;
        const response = new Promise<void>(resolve => { finish = resolve; });
        const readProject = vi.fn(() => ({id: 'embedded', data: {}}));
        const target: ProjectLoadTarget = {
            begin: vi.fn(), release: vi.fn(), installFonts: vi.fn(), appendDynamicScript: vi.fn(),
            installRemoteComponent: vi.fn(), scanComponents: vi.fn(), scanBPController: vi.fn(),
            installProject: vi.fn(), activateProject: vi.fn(), notifyLoaded: vi.fn(),
        };
        try {
            const registration = app.get('projectLoading').registerProjectLoader({
                mode: DesignerMode.PREVIEW, componentData: 'live',
                async open(_id: string, {signal}: DesignerProjectLoadOptions) {
                    requestSignal = signal;
                    await response;
                    return {readProject, dataAccess: {getCommonApi: vi.fn(), executeDatabase: vi.fn()}};
                },
            });
            const factory = await registration.prepare();
            const load = bindings.get(DesignerMode.PREVIEW)!.createLoad(target);
            const pending = load.load('embedded', {referenced: true});
            await app.stopPlugin('project-loading');
            expect(requestSignal?.aborted).toBe(true);
            expect(target.release).toHaveBeenCalledOnce();
            finish();
            await pending;
            expect(readProject).not.toHaveBeenCalled();
            expect(() => factory()).toThrow(expect.objectContaining({name: 'AbortError'}));
            await expect(load.load('late', {referenced: true})).rejects.toMatchObject({name: 'AbortError'});
        } finally {
            finish();
            await app.stop();
        }
    });
});
