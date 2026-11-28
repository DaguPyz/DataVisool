/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {DesignerMode} from '@datavisool/sdk/types';

const {post} = vi.hoisted(() => ({post: vi.fn()}));
vi.hoisted(() => {
    if (!URL.createObjectURL) Object.defineProperty(URL, 'createObjectURL', {value: () => 'blob:test', configurable: true});
    if (!globalThis.Worker) Object.defineProperty(globalThis, 'Worker', {value: class {
        addEventListener() {} removeEventListener() {} postMessage() {} terminate() {}
    }, configurable: true});
});
vi.mock('@/util/HybridCryptoUtil.ts', () => ({HybridCryptoUtil: {encryptRequest: vi.fn()}}));
vi.mock('@/plugins/designer-runtime/internal/designer/manager/DesignerManager.ts', () => ({default: class DesignerManager {}}));
vi.mock('@/plugins/designer-runtime/internal/designer/loader/ComponentCategorize.ts', () => ({
    createComponentCategories: () => [],
    createComponentSubCategories: () => [],
}));
vi.mock('@/framework/core/AbstractDesignerDefinition.ts', () => ({default: class AbstractDesignerDefinition {}}));
vi.mock('@/plugins/designer-runtime/internal/designer/blueprint/util/EventUtil.ts', () => ({default: {}}));

import DesignerProjectView from '@/plugins/designer-runtime/internal/designer/loader/DesignerProjectView';
import DesignerRuntimeContext from '@/plugins/designer-runtime/internal/DesignerRuntimeContext.ts';
import {projectLoaderStrategy} from './support/projectLoaderFixture.ts';

const bundle = (name: string, resources: Record<string, unknown> = {}) => ({
    name, dataJson: JSON.stringify({projectJson: JSON.stringify({name}), ...resources}),
});
async function createLoader() {
    const runtime = new DesignerRuntimeContext(undefined, {post} as never);
    const strategy = await projectLoaderStrategy(DesignerMode.RELEASE, runtime.backendRequest);
    const loader = new DesignerProjectView(DesignerMode.RELEASE, runtime, strategy);
    vi.spyOn(loader, 'scanComponents').mockImplementation(() => {});
    vi.spyOn(loader, 'initDesignerManager').mockResolvedValue();
    vi.spyOn(loader, 'triggerGlobalEvent').mockImplementation(() => {});
    vi.spyOn(loader, 'initializeRuntimeEnv').mockImplementation(() => loader.setLoaded(true));
    return loader;
}
const deferred = <T,>() => {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>(done => { resolve = done; });
    return {promise, resolve};
};

describe('released project loading', () => {
    beforeEach(() => post.mockReset());
    afterEach(() => {
        document.querySelectorAll('script[src*="synthetic-release-script"]').forEach(script => script.remove());
        vi.restoreAllMocks();
    });

    it('accepts absent or null optional script lists and rejects invalid ones', async () => {
        const loader = await createLoader();
        for (const resources of [{}, {dynamicScripts: null}, {dynamicScripts: []}]) {
            post.mockResolvedValueOnce(bundle('Release', resources));
            await expect(loader.load('release')).resolves.toBeUndefined();
        }
        post.mockResolvedValueOnce(bundle('Release', {dynamicScripts: {value: 'invalid'}}));
        await expect(loader.load('release')).rejects.toThrow('动态脚本配置无效');
        loader.cancelLoad();
    });

    it('waits for a listed script before continuing', async () => {
        const loader = await createLoader();
        post.mockResolvedValueOnce(bundle('Release', {dynamicScripts: [{value: '/static/scripts/synthetic-release-script.js'}]}));
        let finished = false;
        const loading = loader.load('release').then(() => { finished = true; });
        await vi.waitFor(() => expect(document.querySelector('script[src*="synthetic-release-script"]')).not.toBeNull());
        const script = document.querySelector('script[src*="synthetic-release-script"]')!;
        expect(script).not.toBeNull();
        expect(finished).toBe(false);
        script.dispatchEvent(new Event('load'));
        await loading;
        expect(finished).toBe(true);
        loader.cancelLoad();
    });

    it('rejects a missing referenced release and retains the identity of a successful one', async () => {
        const loader = await createLoader();
        post.mockResolvedValueOnce(null).mockResolvedValueOnce(bundle('Child'));
        await expect(loader.simpleLoad('missing')).rejects.toThrow('未获取到引用的发布项目数据');
        expect(loader.initDesignerManager).not.toHaveBeenCalled();
        await loader.simpleLoad('child-42');
        expect(loader.initDesignerManager).toHaveBeenCalledExactlyOnceWith({id: 'child-42', name: 'Child'});
        expect(post).toHaveBeenLastCalledWith('/api/release/getReleaseData', {id: 'child-42'}, expect.objectContaining({auth: 'anonymous'}));
        loader.cancelLoad();
    });

    it('ignores an older response after a different release starts loading', async () => {
        const first = deferred<any>(), second = deferred<any>();
        post.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
        const loader = await createLoader();
        const oldLoad = loader.load('old');
        await vi.waitFor(() => expect(post).toHaveBeenCalledOnce());
        const newLoad = loader.load('new');
        second.resolve(bundle('New'));
        await newLoad;
        first.resolve(bundle('Old'));
        await oldLoad;
        expect(loader.initDesignerManager).toHaveBeenCalledExactlyOnceWith({id: 'new', name: 'New'});
        expect(loader.projectInfo).toEqual({id: 'new', name: 'New'});
        loader.cancelLoad();
    });
});
