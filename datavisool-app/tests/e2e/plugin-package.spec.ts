/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {readFile} from 'node:fs/promises';
import {test, expect} from '@playwright/test';
import * as icons from '@datavisool/icons';

const root = new URL('../../../script/verification/fixtures/plugin-package/sales-chart/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', root), 'utf8'));
const packageUrl = '/app-plugins/acme.sales-chart/1.0.0/';

test('host renders an external ESM view with its React, SDK contract, stylesheet and image', async ({page}) => {
    await page.route('**/app-plugins/acme.sales-chart/1.0.0/**', async route => {
        const name = new URL(route.request().url()).pathname.slice(packageUrl.length);
        const type = name.endsWith('.js') ? 'text/javascript' : name.endsWith('.css') ? 'text/css' : 'image/svg+xml';
        await route.fulfill({body: await readFile(new URL(name, root)), contentType: type});
    });
    await page.goto('/login');
    await expect(page.getByRole('textbox', {name: /用户名|Username/})).toBeVisible();
    const meta = await page.evaluate(async ({manifest, url}) => {
        const {loadPluginEntry} = await import('@datavisool/sdk/plugin-package');
        const {createElement} = await import('react');
        const {createRoot} = await import('react-dom/client');
        const plugin = await loadPluginEntry({...manifest, description: '在画布中用条形图展示销售数据。',
            logo: {type: 'image', src: './esm/bars.svg'}}, url);
        const target = document.body.appendChild(document.createElement('div'));
        const reactRoot = createRoot(target);
        let mounted: Promise<void>;
        // Exercise the protocol before the lifecycle/installation stages, using only the declared extension point.
        await plugin.activate({
            get(key: string) {
                if (key !== 'designerLayerRenderers') throw new Error(key);
                return {registerReactComponent(component) {
                    mounted = component.loadView().then(({default: View}) => reactRoot.render(createElement(View)));
                    return () => reactRoot.unmount();
                }};
            },
            onDispose() {},
        } as Parameters<typeof plugin.activate>[0]);
        await mounted!;
        return [plugin.id, plugin.name, plugin.category, plugin.description, plugin.logo];
    }, {manifest, url: packageUrl + 'esm/entry.js'});
    expect(meta).toEqual(['acme.sales-chart', '销售条形图', 'component', '在画布中用条形图展示销售数据。',
        {type: 'image', src: new URL(packageUrl + 'esm/bars.svg', page.url()).href}]);
    const image = page.getByRole('img', {name: '销售条形图'});
    await expect(image).toBeVisible();
    await expect(image).toHaveCSS('width', '160px');
    await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(80);
});

test('rejects invalid manifest, incompatible SDK, missing entry and invalid runtime exports', async ({page}) => {
    await page.route('**/test-entry/*.js', route => {
        const name = new URL(route.request().url()).pathname.split('/').pop();
        if (name === 'missing.js') return route.fulfill({status: 404});
        const entries: Record<string, string> = {
            'activate.js': 'export default function activate() {}',
            'class.js': 'export class activate {}',
            'deactivate.js': 'export function activate() {} export const deactivate = (() => 5)();',
        };
        const body = entries[name!];
        return route.fulfill({body, contentType: 'text/javascript'});
    });
    await page.goto('/login');
    const errors = await page.evaluate(async manifest => {
        const {loadPluginEntry} = await import('@datavisool/sdk/plugin-package');
        const errors: string[] = [];
        for (const [changes, file] of [
            [{category: 'unknown'}, 'unused'], [{sdk: '^1'}, 'unused'], [{}, 'missing'], [{}, 'activate'], [{}, 'class'], [{}, 'deactivate'],
        ] as const) {
            try { await loadPluginEntry({...manifest, ...changes}, '/test-entry/' + file + '.js'); }
            catch (error) { errors.push(String(error)); }
        }
        return errors;
    }, manifest);
    expect(errors).toEqual(['category', 'sdk', '入口加载失败', 'activate', 'activate', 'deactivate'].map(text => expect.stringContaining(text)));
});

test('all built-in plugins have display metadata and an icon from the library', async ({page}) => {
    await page.goto('/login');
    const metadata = await page.evaluate(async () => {
        const {createAppPlugins} = await import('/src/bootstrap/appPlugins.ts');
        const {pluginCategories} = await import('@datavisool/sdk/plugin');
        const {Visloom} = await import('/src/visloom/index.ts');
        return createAppPlugins(new Visloom()).map(({id, name, description, category, logo}) => ({
            id, valid: !!name?.trim() && !!description?.trim() && pluginCategories.includes(category),
            icon: logo?.type === 'icon' ? logo.name : '',
        }));
    });
    const iconNames = new Set(Object.entries(icons).filter(([, icon]) => typeof icon === 'function').map(([name]) => name));
    expect(metadata.length).toBeGreaterThan(0);
    expect(metadata.filter(plugin => !plugin.valid || !iconNames.has(plugin.icon))).toEqual([]);
});
