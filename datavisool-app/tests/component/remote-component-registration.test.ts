/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {afterEach, describe, expect, it, vi} from 'vitest';
import {projectLoaderStrategy} from './support/projectLoaderFixture.ts';
import DesignerProjectView from '@/plugins/designer-runtime/internal/designer/loader/DesignerProjectView';
import DesignerRuntimeContext from '@/plugins/designer-runtime/internal/DesignerRuntimeContext';
import {DesignerMode} from '@datavisool/sdk/types';
import ProjectBrowserResources, {getRemoteScriptId} from '@/plugins/project-loading/ProjectBrowserResources.ts';
import type {ProjectLoadOperation, RemoteProjectComponent} from '@datavisool/sdk/plugin/contracts/projectLoading';

const browserLoads = new Map<DesignerProjectView, {controller: AbortController; resources: ProjectBrowserResources}>();

function loadRemoteScript(target: DesignerProjectView, resource: RemoteProjectComponent) {
    const load = browserLoads.get(target);
    if (!load) throw new Error('Missing browser load for test');
    return load.resources.loadRemoteComponent(resource, target);
}

const {getAllRemoteComponents} = vi.hoisted(() => {
    if (!URL.createObjectURL) Object.defineProperty(URL, 'createObjectURL', {value: () => 'blob:test', configurable: true});
    if (!globalThis.Worker) Object.defineProperty(globalThis, 'Worker', {value: class {
        addEventListener() {} removeEventListener() {} postMessage() {} terminate() {}
    }, configurable: true});
    return {getAllRemoteComponents: vi.fn()};
});

const loaders = new Set<DesignerProjectView>();
const operations = new Set<ProjectLoadOperation>();
const createLoader = (runtimeContext = new DesignerRuntimeContext(undefined, {} as never), binding?: Awaited<ReturnType<typeof projectLoaderStrategy>>) => {
    const loader = new DesignerProjectView(DesignerMode.EDIT, runtimeContext, binding);
    loaders.add(loader);
    const controller = new AbortController();
    browserLoads.set(loader, {controller, resources: new ProjectBrowserResources(controller.signal)});
    return loader;
};

vi.mock('@/plugins/designer-runtime/internal/designer/manager/DesignerManager.ts', () => ({default: class DesignerManager {}}));
vi.mock('@/plugins/project-loading/builtinProjectComponents.ts', () => ({builtinProjectComponents: []}));
vi.mock('@/plugins/designer-runtime/internal/designer/blueprint/util/EventUtil.ts', () => ({default: {}}));
vi.mock('@/api/engineering/BaseApi.ts', () => ({BaseApi: class {getAllRemoteComponents = getAllRemoteComponents; getProjectData = async (id: string) => ({id, data: {}});}}));

describe('remote component registration', () => {
    afterEach(() => {
        for (const {controller, resources} of browserLoads.values()) {
            controller.abort();
            resources.dispose();
        }
        browserLoads.clear();
        for (const operation of operations) operation.cancel();
        operations.clear();
        for (const loader of loaders) loader.runtimeContext.dispose();
        loaders.clear();
        document.querySelectorAll('script[data-id]').forEach(script => script.remove());
        delete window.__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__;
        window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ = undefined;
        vi.restoreAllMocks();
        getAllRemoteComponents.mockReset();
    });

    it('loads a current component and maps its resource base', async () => {
        const format = 'current';
        const loader = createLoader();
        const register = vi.spyOn(loader, 'registerRemoteComponent');
        const promise = loadRemoteScript(loader, {id: format, url: '/static/components/example/index.js'});
        await vi.waitFor(() => expect(document.querySelector(`script[data-id="${format}"]`)).not.toBeNull());
        const script = document.querySelector(`script[data-id="${format}"]`) as HTMLScriptElement;
        expect(script).not.toBeNull();
        const baseUrl = new URL('./', script.src).href;
        expect(window.__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__?.['index.js']).toBe(baseUrl);
        expect(script.getAttribute('data-datavisool-remote-base-url')).toBe(baseUrl);
        const Entry = class {getBaseInfo() {return {compKey: 'Example'};}};
        window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ = Entry;
        script.dispatchEvent(new Event('load'));
        await expect(promise).resolves.toBeUndefined();
        expect(register).toHaveBeenCalledWith(Entry, expect.objectContaining({id: format}));
        expect(loader.runtimeContext.registry.remoteComponents.Example.id).toBe(format);
        expect(window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__).toBeUndefined();
    });

    it('keeps a remote definition in the runtime registry that loaded it', async () => {
        const owner = createLoader();
        const other = createLoader();
        class Entry {
            getBaseInfo() { return {compKey: 'Owned'}; }
            getCategorize() { return null; }
            getSubCategorize() { return null; }
        }
        const load = loadRemoteScript(owner, {id: 'owned', url: '/static/components/owned/index.js'});
        await vi.waitFor(() => expect(document.querySelector('script[data-id="owned"]')).not.toBeNull());
        window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ = Entry as any;
        document.querySelector('script[data-id="owned"]')!.dispatchEvent(new Event('load'));
        await expect(load).resolves.toBeUndefined();

        expect(owner.runtimeContext.registry.remoteComponents.Owned.id).toBe('owned');
        expect(owner.runtimeContext.registry.definitions.Owned).toBeInstanceOf(Entry);
        expect(other.runtimeContext.registry.remoteComponents).toEqual({});
        expect(other.runtimeContext.registry.definitions).toEqual({});
    });

    it('keeps the registered metadata when another load reuses the script without metadata', async () => {
        const first = createLoader();
        const second = createLoader(first.runtimeContext);
        const url = '/static/components/shared/index.js';
        const documentInfo = {componentType: 'Shared'} as NonNullable<RemoteProjectComponent['documentInfo']>;
        const initial = loadRemoteScript(first, {id: 'shared', url, documentInfo});
        await vi.waitFor(() => expect(document.querySelector('script[data-id="shared"]')).not.toBeNull());
        window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ = class {getBaseInfo() {return {compKey: 'Shared'};}};
        document.querySelector('script[data-id="shared"]')!.dispatchEvent(new Event('load'));
        await initial;

        await loadRemoteScript(second, {id: 'shared', url: new URL(url, document.baseURI).href});
        expect(document.querySelectorAll('script[data-id="shared"]')).toHaveLength(1);
        expect(first.runtimeContext.registry.remoteComponents.Shared).toEqual({id: 'shared', script: url, documentInfo});
    });

    it('rejects a script without a registration and removes it', async () => {
        const loader = createLoader();
        const promise = loadRemoteScript(loader, {id: 'missing', url: '/static/components/missing.js'});
        await vi.waitFor(() => expect(document.querySelector('script[data-id="missing"]')).not.toBeNull());
        const script = document.querySelector('script[data-id="missing"]') as HTMLScriptElement;
        script.dispatchEvent(new Event('load'));
        await expect(promise).rejects.toThrow('Remote component not found on window.');
        expect(document.querySelector('script[data-id="missing"]')).toBeNull();
    });

    it('does not mistake a stale registration for the newly loaded script', async () => {
        const loader = createLoader();
        window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ = class Stale {} as any;
        const load = loadRemoteScript(loader, {id: 'stale', url: '/static/components/stale.js'});
        const rejection = expect(load).rejects.toThrow('Remote component not found on window.');
        await vi.waitFor(() => expect(document.querySelector('script[data-id="stale"]')).not.toBeNull());
        expect(window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__).toBeUndefined();
        document.querySelector('script[data-id="stale"]')!.dispatchEvent(new Event('load'));
        await rejection;
        expect(loader.runtimeContext.registry.remoteComponents).toEqual({});
    });

    it('rejects initialization failures without publishing a partial component', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const loader = createLoader();
        const load = loadRemoteScript(loader, {id: 'broken-definition', url: '/static/components/broken.js'});
        const rejection = expect(load).rejects.toThrow('base info failed');
        await vi.waitFor(() => expect(document.querySelector('script[data-id="broken-definition"]')).not.toBeNull());
        window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ = class {
            getBaseInfo(): never { throw new Error('base info failed'); }
        } as any;
        document.querySelector('script[data-id="broken-definition"]')!.dispatchEvent(new Event('load'));
        await rejection;
        expect(loader.runtimeContext.registry.remoteComponents.Broken).toBeUndefined();
        expect(loader.runtimeContext.registry.definitions.Broken).toBeUndefined();
        expect(document.querySelector('script[data-id="broken-definition"]')).toBeNull();
    });

    it('rejects definitions without a component type', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const loader = createLoader();
        const load = loadRemoteScript(loader, {id: 'no-type', url: '/static/components/no-type.js'});
        const rejection = expect(load).rejects.toThrow('组件缺少类型标识');
        await vi.waitFor(() => expect(document.querySelector('script[data-id="no-type"]')).not.toBeNull());
        window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ = class {getBaseInfo() {return {};}} as any;
        document.querySelector('script[data-id="no-type"]')!.dispatchEvent(new Event('load'));
        await rejection;
        expect(loader.runtimeContext.registry.remoteComponents).toEqual({});
        expect(loader.runtimeContext.registry.definitions).toEqual({});
    });

    it('ignores query and fragment text when mapping the resource base', async () => {
        const loader = createLoader();
        const load = loadRemoteScript(loader, {id: 'query', url: '/static/components/example/index.js?version=/v1#section'});
        await vi.waitFor(() => expect(document.querySelector('script[data-id="query"]')).not.toBeNull());
        const script = document.querySelector('script[data-id="query"]') as HTMLScriptElement;
        expect(window.__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__?.['index.js']).toBe(new URL('./', script.src).href);
        window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ = class {getBaseInfo() {return {compKey: 'Query'};}};
        script.dispatchEvent(new Event('load'));
        await expect(load).resolves.toBeUndefined();
    });

    it('serializes simultaneous loads across loaders so identical entry names keep their own resource bases', async () => {
        const runtimeContext = new DesignerRuntimeContext(undefined, {} as never);
        const first = createLoader(runtimeContext);
        const second = createLoader(runtimeContext);
        const firstLoad = loadRemoteScript(first, {id: 'first', url: '/static/components/first/index.js'});
        const secondLoad = loadRemoteScript(second, {id: 'second', url: '/static/components/second/index.js'});
        await vi.waitFor(() => expect(document.querySelector('script[data-id="first"]')).not.toBeNull());
        expect(document.querySelector('script[data-id="second"]')).toBeNull();
        const firstScript = document.querySelector('script[data-id="first"]') as HTMLScriptElement;
        expect(window.__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__?.['index.js']).toBe(new URL('./', firstScript.src).href);
        window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ = class {getBaseInfo() {return {compKey: 'First'};}} as any;
        firstScript.dispatchEvent(new Event('load'));
        await firstLoad;

        await vi.waitFor(() => expect(document.querySelector('script[data-id="second"]')).not.toBeNull());
        const secondScript = document.querySelector('script[data-id="second"]') as HTMLScriptElement;
        expect(window.__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__?.['index.js']).toBe(new URL('./', secondScript.src).href);
        window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ = class {getBaseInfo() {return {compKey: 'Second'};}} as any;
        secondScript.dispatchEvent(new Event('load'));
        await secondLoad;
        expect(runtimeContext.registry.remoteComponents.First.id).toBe('first');
        expect(runtimeContext.registry.remoteComponents.Second.id).toBe('second');
    });

    it('loads different packages with the same entry filename from relative server paths', async () => {
        getAllRemoteComponents.mockResolvedValue([
            {id: 'one', url: 'static/components/first/index.js'},
            {id: 'two', url: 'static/components/second/index.js'},
        ]);
        const runtime = new DesignerRuntimeContext(undefined as never, undefined, {get: async () => []} as never);
        const strategy = await projectLoaderStrategy(DesignerMode.EDIT, runtime.backendRequest);
        const loader = createLoader(runtime, strategy);
        vi.spyOn(loader, 'installProject').mockResolvedValue();
        vi.spyOn(loader, 'activateProject').mockImplementation(() => {});
        vi.spyOn(loader, 'notifyLoaded').mockImplementation(() => {});
        const operation = strategy.createLoad(loader);
        operations.add(operation);
        const load = operation.load('remote-components-project', {referenced: false});
        await vi.waitFor(() => expect(document.querySelectorAll('script[data-id]')).toHaveLength(1));
        const first = document.querySelector('script[data-id]') as HTMLScriptElement;
        expect(first.src).toContain('/static/components/first/index.js');
        window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ = class {getBaseInfo() {return {compKey: 'First'};}} as any;
        first.dispatchEvent(new Event('load'));
        await vi.waitFor(() => expect(document.querySelectorAll('script[data-id]')).toHaveLength(2));
        const second = document.querySelectorAll('script[data-id]')[1] as HTMLScriptElement;
        expect(second.src).toContain('/static/components/second/index.js');
        expect(second.dataset.id).not.toBe(first.dataset.id);
        window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ = class {getBaseInfo() {return {compKey: 'Second'};}} as any;
        second.dispatchEvent(new Event('load'));
        await load;
        expect(Object.keys(loader.runtimeContext.registry.remoteComponents)).toEqual(['First', 'Second']);
    });

    it('normalizes equivalent URLs while distinguishing different external origins', () => {
        expect(getRemoteScriptId('static/components/x/index.js?v=1')).toBe(getRemoteScriptId('/static/components/x/index.js#fragment'));
        expect(getRemoteScriptId('https://one.example/static/components/x/index.js')).not.toBe(getRemoteScriptId('https://two.example/static/components/x/index.js'));
    });

    it('continues the queue after a component fails to load', async () => {
        const loader = createLoader();
        const failed = loadRemoteScript(loader, {id: 'failed', url: '/static/components/failed.js'});
        const failedAssertion = expect(failed).rejects.toThrow('Failed to load script');
        const next = loadRemoteScript(loader, {id: 'next', url: '/static/components/next.js'});
        await vi.waitFor(() => expect(document.querySelector('script[data-id="failed"]')).not.toBeNull());
        document.querySelector('script[data-id="failed"]')!.dispatchEvent(new Event('error'));
        await failedAssertion;
        await vi.waitFor(() => expect(document.querySelector('script[data-id="next"]')).not.toBeNull());
        window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ = class {getBaseInfo() {return {compKey: 'Next'};}};
        document.querySelector('script[data-id="next"]')!.dispatchEvent(new Event('load'));
        await expect(next).resolves.toBeUndefined();
        expect(loader.runtimeContext.registry.remoteComponents.Next.id).toBe('next');
    });

    it('retries a simultaneous request for the same component if the first attempt fails', async () => {
        const loader = createLoader();
        const first = loadRemoteScript(loader, {id: 'retry', url: '/static/components/retry.js'});
        const firstAssertion = expect(first).rejects.toThrow('Failed to load script');
        const second = loadRemoteScript(loader, {id: 'retry', url: '/static/components/retry.js'});
        await vi.waitFor(() => expect(document.querySelector('script[data-id="retry"]')).not.toBeNull());
        const failedScript = document.querySelector('script[data-id="retry"]')!;
        failedScript.dispatchEvent(new Event('error'));
        await firstAssertion;
        await vi.waitFor(() => {
            expect(document.querySelector('script[data-id="retry"]')).not.toBeNull();
            expect(document.querySelector('script[data-id="retry"]')).not.toBe(failedScript);
        });
        const retryScript = document.querySelector('script[data-id="retry"]');
        expect(retryScript).not.toBeNull();
        window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ = class {getBaseInfo() {return {compKey: 'Retried'};}};
        retryScript!.dispatchEvent(new Event('load'));
        await expect(second).resolves.toBeUndefined();
    });
});
