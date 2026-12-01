/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {describe, expect, it, vi} from 'vitest';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/designerSession';
import type {
    DesignerProjectLoadOptions, ManagedProjectSession, ProjectLoadBinding, ProjectLoadTarget,
} from '@datavisool/sdk/plugin/contracts/projectLoading';
import {DesignerMode} from '@datavisool/sdk/types';
import {Visloom} from '@/visloom/index.ts';
import {createProjectLoadingPlugin} from '@/plugins/project-loading/projectLoadingPlugin.ts';
import {createEditProjectLoaderPlugin} from '@/plugins/edit-project-loader/editProjectLoaderPlugin.ts';
import {createPreviewProjectLoaderPlugin} from '@/plugins/preview-project-loader/previewProjectLoaderPlugin.ts';
import {createReleaseProjectLoaderPlugin} from '@/plugins/release-project-loader/releaseProjectLoaderPlugin.ts';

vi.mock('@/plugins/project-loading/builtinProjectComponents.ts', () => ({builtinProjectComponents: []}));

function renderingHost(create: () => ManagedProjectSession = () => { throw new Error('This fixture only prepares the renderer'); }) {
    const bindings = new Map<DesignerMode, ProjectLoadBinding>();
    const prepare = async (binding: ProjectLoadBinding) => {
        bindings.set(binding.mode, binding);
        return create;
    };
    const plugin: Plugin = {
        id: 'test-renderer', version: '0.1.0', requires: [], provides: ['designerProjectHost', 'designerSession', 'backendRequest', 'blueprintRuntime'],
        activate(context) {
            context.provide('backendRequest', {get: vi.fn().mockResolvedValue([]), post: vi.fn()} as never);
            context.provide('blueprintRuntime', {prepareNodes: vi.fn()} as never);
            context.provide('designerProjectHost', {prepare, prepareEditing: prepare});
            context.provide('designerSession', {prepareProject: prepare} as never);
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
            begin: vi.fn(), release: vi.fn(), setEditorFontNames: vi.fn(),
            registerRemoteComponent: vi.fn(), registerBuiltinComponent: vi.fn(),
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

    it('provides the page load method and cancels its pending request when the page session closes', async () => {
        let loaded = false;
        let pendingSignal: AbortSignal | undefined;
        let finish!: () => void;
        const delayed = new Promise<void>(resolve => { finish = resolve; });
        const readProject = vi.fn();
        const target: ProjectLoadTarget = {
            begin: vi.fn(() => { loaded = false; }),
            release: vi.fn(() => { loaded = false; }),
            setEditorFontNames: vi.fn(), registerBuiltinComponent: vi.fn(), registerRemoteComponent: vi.fn(),
            installProject: vi.fn(), activateProject: vi.fn(() => { loaded = true; }), notifyLoaded: vi.fn(),
        };
        const canvas: ManagedProjectSession = {
            get loaded() { return loaded; },
            loadTarget: target,
            getProjectId: vi.fn(), getSnapshot: vi.fn(), readRemoteComponentPaths: vi.fn(), renderCanvas: vi.fn(),
            beforeProjectLoad: vi.fn(), afterProjectLoad: vi.fn(),
            pauseForStop: vi.fn(), prepareForStop: vi.fn(), cancelStop: vi.fn(), close: vi.fn(),
        };
        const {plugin} = renderingHost(() => canvas);
        const app = new Visloom();
        await app.start([createProjectLoadingPlugin(), plugin]);
        try {
            const dataAccess = {getCommonApi: vi.fn(), executeDatabase: vi.fn()};
            const open = vi.fn(async (id: string, {signal}: DesignerProjectLoadOptions) => {
                if (id === 'pending') {
                    pendingSignal = signal;
                    await delayed;
                    return {readProject, dataAccess};
                }
                return {readProject: () => ({id, data: {}}), dataAccess};
            });
            const registration = app.get('projectLoading').registerProjectLoader({
                mode: DesignerMode.EDIT, componentData: 'saved', open,
            });
            const create = await registration.prepare();
            const session = create();
            await session.load('first', 'password');
            expect(open).toHaveBeenCalledWith('first', expect.objectContaining({password: 'password', referenced: false}));
            expect(target.installProject).toHaveBeenCalledOnce();
            expect(canvas.beforeProjectLoad).toHaveBeenCalledOnce();
            expect(canvas.afterProjectLoad).toHaveBeenCalledOnce();

            const pending = session.load('pending');
            session.close();
            session.close();
            expect(pendingSignal?.aborted).toBe(true);
            expect(canvas.close).toHaveBeenCalledOnce();
            expect(target.release).toHaveBeenCalledTimes(2);
            finish();
            await pending;
            expect(readProject).not.toHaveBeenCalled();
            expect(canvas.afterProjectLoad).toHaveBeenCalledOnce();
            expect(() => session.load('closed')).toThrow('Designer project session is closed.');
        } finally {
            finish();
            await app.stop();
        }
    });
});
