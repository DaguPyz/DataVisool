/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import ProjectBrowserResources from '@/plugins/project-loading/ProjectBrowserResources.ts';

vi.hoisted(() => {
    if (!URL.createObjectURL) Object.defineProperty(URL, 'createObjectURL', {value: () => 'blob:test', configurable: true});
    if (!globalThis.Worker) Object.defineProperty(globalThis, 'Worker', {value: class {
        addEventListener() {}
        removeEventListener() {}
        postMessage() {}
        terminate() {}
    }, configurable: true});
});

const loads: (() => void)[] = [];
let baseUrlMapDescriptor: PropertyDescriptor | undefined;
let registrationDescriptor: PropertyDescriptor | undefined;
const previousBaseUrl = '/existing-package-assets/';

function createLoad() {
    const controller = new AbortController();
    const resources = new ProjectBrowserResources(controller.signal);
    const dispose = () => {
        controller.abort();
        resources.dispose();
    };
    loads.push(dispose);
    return {resources, dispose};
}

async function loadRemoteScript(load: ReturnType<typeof createLoad>, id: string, directory: string): Promise<HTMLScriptElement> {
    const pending = load.resources.loadRemoteComponent(
        {id, url: `/static/components/${directory}/index.js`}, {registerRemoteComponent: vi.fn()},
    );
    await vi.waitFor(() => expect(document.querySelector(`script[data-id="${id}"]`)).not.toBeNull());
    const script = document.querySelector(`script[data-id="${id}"]`) as HTMLScriptElement;
    window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ = class {};
    script.dispatchEvent(new Event('load'));
    await expect(pending).resolves.toBeUndefined();
    return script;
}

describe('project load resource mapping ownership', () => {
    beforeEach(() => {
        baseUrlMapDescriptor = Object.getOwnPropertyDescriptor(window, '__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__');
        registrationDescriptor = Object.getOwnPropertyDescriptor(window, '__DATAVISOOL_REMOTE_COMPONENT_TEMP__');
        window.__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__ = {'index.js': previousBaseUrl};
        window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ = undefined;
    });

    afterEach(() => {
        loads.splice(0).reverse().forEach(dispose => dispose());
        document.querySelectorAll('script[data-id]').forEach(script => script.remove());
        if (baseUrlMapDescriptor)
            Object.defineProperty(window, '__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__', baseUrlMapDescriptor);
        else
            Reflect.deleteProperty(window, '__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__');
        if (registrationDescriptor)
            Object.defineProperty(window, '__DATAVISOOL_REMOTE_COMPONENT_TEMP__', registrationDescriptor);
        else
            Reflect.deleteProperty(window, '__DATAVISOOL_REMOTE_COMPONENT_TEMP__');
        vi.restoreAllMocks();
    });

    it('keeps the surviving loader mapping and restores the preexisting value in either cancel order', async () => {
        const first = createLoad();
        const second = createLoad();

        const firstScript = await loadRemoteScript(first, 'resource-first-a', 'first-a');
        const secondScript = await loadRemoteScript(second, 'resource-second-a', 'second-a');
        const firstBase = new URL('./', firstScript.src).href;
        const secondBase = new URL('./', secondScript.src).href;
        expect(window.__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__?.['index.js']).toBe(secondBase);

        first.dispose();
        expect(window.__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__?.['index.js']).toBe(secondBase);
        second.dispose();
        expect(window.__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__?.['index.js']).toBe(previousBaseUrl);

        const firstAgain = createLoad();
        const secondAgain = createLoad();
        const firstScriptAgain = await loadRemoteScript(firstAgain, 'resource-first-b', 'first-b');
        const secondScriptAgain = await loadRemoteScript(secondAgain, 'resource-second-b', 'second-b');
        const firstBaseAgain = new URL('./', firstScriptAgain.src).href;
        const secondBaseAgain = new URL('./', secondScriptAgain.src).href;
        expect(window.__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__?.['index.js']).toBe(secondBaseAgain);

        secondAgain.dispose();
        expect(window.__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__?.['index.js']).toBe(firstBaseAgain);
        const activeBase = window.__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__?.['index.js'];
        expect(activeBase).toBeDefined();
        expect(new URL('chart.png', activeBase!).href)
            .toBe(new URL('./chart.png', firstScriptAgain.src).href);
        firstAgain.dispose();
        expect(window.__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__?.['index.js']).toBe(previousBaseUrl);

        // Keep both resolved bases in the assertion set so the fixtures prove different directories.
        expect(firstBase).not.toBe(secondBase);
        expect(firstBaseAgain).not.toBe(secondBaseAgain);
    });
});
