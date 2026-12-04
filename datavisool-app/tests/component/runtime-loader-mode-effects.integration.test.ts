/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {afterEach, describe, expect, it, vi} from 'vitest';
import {DesignerMode} from '@datavisool/sdk/types';
import type {ProjectLoadOperation} from '@datavisool/sdk/plugin/contracts/projectLoading';

const api = vi.hoisted(() => ({
    getProjectData: vi.fn(),
    releasePost: vi.fn(),
}));

vi.hoisted(() => {
    if (!URL.createObjectURL) Object.defineProperty(URL, 'createObjectURL', {value: () => 'blob:test', configurable: true});
    if (!globalThis.Worker) Object.defineProperty(globalThis, 'Worker', {value: class {
        addEventListener() {}
        removeEventListener() {}
        postMessage() {}
        terminate() {}
    }, configurable: true});
});

vi.mock('@/api/engineering/BaseApi.ts', () => ({
    BaseApi: class {getProjectData = api.getProjectData; getAllRemoteComponents = async () => [];},
}));

import DesignerRuntimeContext from '@/plugins/designer-runtime/internal/DesignerRuntimeContext.ts';
import ProjectBrowserResources from '@/plugins/project-loading/ProjectBrowserResources.ts';
import DesignerProjectView from '@/plugins/designer-runtime/internal/designer/loader/DesignerProjectView.ts';
import {Visloom} from '@/visloom/index.ts';
import {createBlueprintRuntime} from '@/plugins/blueprint-runtime/internal/createBlueprintRuntime.ts';
import {createBlueprintGlobalNodePlugin} from '@/plugins/blueprint-node-global/blueprintGlobalNodePlugin.ts';
import {createBlueprintTimerNodePlugin} from '@/plugins/blueprint-node-timer/blueprintTimerNodePlugin.ts';

import {projectLoaderStrategy} from './support/projectLoaderFixture.ts';

import {builtinInstance} from './support/builtinComponentDefinition.ts';

const createInstance = () => builtinInstance('base-text');

const initialEnvironment = Object.getOwnPropertyDescriptor(window, 'DATAVISOOL_ENV');
const activeLoaders: Array<{target: DesignerProjectView; operation: ProjectLoadOperation}> = [];
const activePluginRuntimes: Visloom[] = [];

function createLoad(target: DesignerProjectView) {
    const operation = target.strategy!.createLoad(target);
    activeLoaders.push({target, operation});
    return operation;
}

afterEach(async () => {
    for (const runtime of activePluginRuntimes.splice(0)) await runtime.stop();
    activeLoaders.splice(0).reverse().forEach(({target, operation}) => {
        try { operation.cancel(); } catch { /* Keep cleanup independent between loader fixtures. */ }
        try { target.runtimeContext.dispose(); } catch { /* Keep cleanup independent between loader fixtures. */ }
    });
    vi.useRealTimers();
    if (initialEnvironment) Object.defineProperty(window, 'DATAVISOOL_ENV', initialEnvironment);
    else Reflect.deleteProperty(window, 'DATAVISOOL_ENV');
    api.getProjectData.mockReset();
    api.releasePost.mockReset();
    vi.restoreAllMocks();
});

const projectData = (id: string) => ({
    id,
    name: `embedded ${id}`,
    canvasManager: {width: 800, height: 600},
    layerManager: {
        layerHeader: 'component',
        layerTail: 'component',
        layerConfigs: {
            component: {id: 'component', type: 'BaseText', name: 'Text', x: 0, y: 0, width: 100, height: 30},
        },
        elemConfigs: {
            component: {base: {id: 'component', type: 'BaseText', name: 'Text'}, data: {sourceType: 'static', value: 'ready'}},
        },
    },
    bluePrintManager: [{
        pageId: 'runtime-events',
        pageName: 'Runtime events',
        bpNodeLayoutMap: {
            global: {id: 'global', type: 'BPGlobalNode'},
            timer: {id: 'timer', type: 'BPTimerNode'},
        },
        bpNodeConfigMap: {
            global: {id: 'global'},
            timer: {id: 'timer', interval: 60, loop: false},
        },
        bpLines: {},
        bpAPMap: {},
        bpAPLineMap: {},
    }],
    globalVariableManager: {globalVariables: {
        automatic: {id: 'automatic', key: 'automatic', value: null, bindTarget: [], reRender: false},
    }},
});

async function installReadyRuntimeFixtures(loader: DesignerProjectView, nodes: ReturnType<typeof createBlueprintRuntime>) {
    const triggerComponentEvent = vi.fn();
    const startAutomaticVariable = vi.fn();
    const initializeRuntimeEnv = loader.initializeRuntimeEnv.bind(loader);
    const runtime = new Visloom();
    await runtime.start([{
        id: 'fixture-blueprint-nodes', version: '0.1.0', requires: [], provides: ['blueprintNodes'],
        activate(context) { context.provide('blueprintNodes', nodes); },
    }, createBlueprintGlobalNodePlugin(), createBlueprintTimerNodePlugin()]);
    activePluginRuntimes.push(runtime);
    await nodes.runtime.prepareNodes();
    vi.spyOn(loader, 'registerBuiltinComponent').mockImplementation(() => undefined);
    vi.spyOn(loader, 'initializeRuntimeEnv').mockImplementation((projectId, manager) => {
        initializeRuntimeEnv(projectId, manager);
        const controller = createInstance();
        controller.config = {base: {id: 'component', type: 'BaseText', name: 'Text'}} as never;
        controller.index = 0;
        manager.layerManager.controllers.component = controller;
        manager.bpExecutor.triggerComponentEvent = triggerComponentEvent;
        manager.globalVariableManager.globalVariableInstance.automatic.start = startAutomaticVariable as never;
    });
    return {triggerComponentEvent, startAutomaticVariable};
}

function configureProjectSource(loader: DesignerProjectView) {
    if (loader.mode === DesignerMode.RELEASE) {
        api.releasePost.mockResolvedValueOnce({
            name: 'Published project',
            dataJson: JSON.stringify({
                projectJson: JSON.stringify(projectData('embedded-release-id')),
                dynamicScripts: [], components: [], fonts: [],
            }),
        });
        return;
    }
    api.getProjectData.mockResolvedValueOnce({
        id: 'api-project-id', name: 'API project', data: projectData('embedded-api-id'),
    });
}

describe('runtime mode effects through project loaders', () => {
    it('loads EDIT data from the editor API without starting automatic runtime events', async () => {
        vi.useFakeTimers();
        window.DATAVISOOL_ENV = {} as never;
        const nodes = createBlueprintRuntime();
        const runtime = new DesignerRuntimeContext(nodes.runtime, undefined, {
            get: async (path: string) => path.startsWith('/api/dynamicScript/list') ? [null, {url: '/saved-script.js'}] : [],
            post: api.releasePost,
        } as never);
        const loader = new DesignerProjectView(DesignerMode.EDIT, runtime, await projectLoaderStrategy(DesignerMode.EDIT, runtime.backendRequest));
        const addScript = vi.spyOn(ProjectBrowserResources.prototype, 'appendDynamicScript').mockResolvedValue();
        const load = createLoad(loader);
        const {triggerComponentEvent, startAutomaticVariable} = await installReadyRuntimeFixtures(loader, nodes);
        configureProjectSource(loader);

        await load.load('project-id', {referenced: false});
        await vi.advanceTimersByTimeAsync(200);

        expect(api.getProjectData).toHaveBeenCalledOnce();
        expect(addScript).toHaveBeenCalledExactlyOnceWith('/saved-script.js');
        expect(api.releasePost).not.toHaveBeenCalled();
        expect(loader.designerManager.id).toBe('api-project-id');
        expect(loader.loaded).toBe(true);
        expect(triggerComponentEvent).not.toHaveBeenCalled();
        expect(startAutomaticVariable).not.toHaveBeenCalled();
    });

    it('loads PREVIEW data from the project API and starts loaded, global, and timer effects', async () => {
        vi.useFakeTimers();
        window.DATAVISOOL_ENV = {} as never;
        const nodes = createBlueprintRuntime();
        const runtime = new DesignerRuntimeContext(nodes.runtime, undefined, {
            get: async () => [],
            post: api.releasePost,
        } as never);
        const loader = new DesignerProjectView(DesignerMode.PREVIEW, runtime, await projectLoaderStrategy(DesignerMode.PREVIEW, runtime.backendRequest));
        const load = createLoad(loader);
        const {triggerComponentEvent, startAutomaticVariable} = await installReadyRuntimeFixtures(loader, nodes);
        configureProjectSource(loader);

        await load.load('project-id', {referenced: false});
        await vi.advanceTimersByTimeAsync(50);

        expect(api.getProjectData).toHaveBeenCalledOnce();
        expect(api.releasePost).not.toHaveBeenCalled();
        expect(loader.designerManager.id).toBe('api-project-id');
        expect(loader.loaded).toBe(true);
        expect(triggerComponentEvent).toHaveBeenCalledWith('component', 'loaded', expect.anything(), 0);
        expect(triggerComponentEvent).toHaveBeenCalledWith('global', 'allLoaded', null);
        expect(triggerComponentEvent).toHaveBeenCalledWith('timer', 'scheduledExecute', null);
        expect(startAutomaticVariable).toHaveBeenCalledOnce();
    });

    it('loads RELEASE data from its bundle and starts the same runtime effects', async () => {
        vi.useFakeTimers();
        window.DATAVISOOL_ENV = {} as never;
        const nodes = createBlueprintRuntime();
        const runtime = new DesignerRuntimeContext(nodes.runtime, undefined, {
            get: async () => [],
            post: api.releasePost,
        } as never);
        const loader = new DesignerProjectView(DesignerMode.RELEASE, runtime, await projectLoaderStrategy(DesignerMode.RELEASE, runtime.backendRequest));
        const load = createLoad(loader);
        const {triggerComponentEvent, startAutomaticVariable} = await installReadyRuntimeFixtures(loader, nodes);
        configureProjectSource(loader);

        await load.load('release-id', {referenced: false});
        await vi.advanceTimersByTimeAsync(50);

        expect(api.releasePost).toHaveBeenCalledOnce();
        expect(api.releasePost).toHaveBeenCalledWith('/api/release/getReleaseData', expect.objectContaining({id: 'release-id'}), expect.anything());
        expect(api.getProjectData).not.toHaveBeenCalled();
        expect(loader.designerManager.id).toBe('release-id');
        expect(loader.loaded).toBe(true);
        expect(triggerComponentEvent).toHaveBeenCalledWith('component', 'loaded', expect.anything(), 0);
        expect(triggerComponentEvent).toHaveBeenCalledWith('global', 'allLoaded', null);
        expect(triggerComponentEvent).toHaveBeenCalledWith('timer', 'scheduledExecute', null);
        expect(startAutomaticVariable).toHaveBeenCalledOnce();
    });
});
