/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {expect, test} from '@playwright/test';

const fontName = 'MigrationFixtureFont';
const fontUrl = '/static/fixture-assets/migration-font.ttf';
const scriptUrl = '/static/fixture-assets/migration-script.js';
const remoteUrl = '/static/fixture-assets/migration-remote.js';
const remoteType = 'MigrationRemoteText';
const fontBytes = readFileSync(fileURLToPath(new URL('../../../测试资源/bea6c59f2bcb4a4e8e0bdb8a89c64e1f.ttf', import.meta.url)));
const legacyProject = {
    canvasManager: {width: 840, height: 480, adaptationType: 'none'},
    layerManager: {
        layerHeader: 'legacy-remote-text', layerTail: 'legacy-remote-text',
        layerConfigs: {
            'legacy-remote-text': {id: 'legacy-remote-text', type: remoteType, name: '旧远程文本', x: 20, y: 20, width: 240, height: 80, order: 1},
        },
        elemConfigs: {
            'legacy-remote-text': {
                base: {id: 'legacy-remote-text', type: remoteType, name: '旧远程文本'},
                style: {color: '#ffffff', fontSize: 20, fontFamily: fontName, alignItems: 'center', justifyContent: 'center', lineHeight: 1, letterSpacing: 0},
                data: {sourceType: 'static', value: '旧项目资源兼容', staticData: {value: '旧项目资源兼容'}},
            },
        },
    },
};
const remoteScript = `(() => {
    const {AbstractDesignerController, AbstractDesignerDefinition} = window.DataVisoolSDK;
    class RemoteTextController extends AbstractDesignerController {
        async create(container, config, executor, index) {
            await super.create(container, config, executor, index);
            if (!this.designerManager) throw new Error('Legacy manager is missing.');
            const text = this.instance = document.createElement('div');
            text.className = 'base-text-component';
            text.style.fontFamily = config.style.fontFamily;
            text.textContent = config.data.value;
            container.append(text);
        }
        getConfig() { return this.config; }
        update(config) { this.config = {...this.config, ...config}; }
        changeData(value) {
            this.instance.textContent = value;
            this.instance.dataset.liveData = 'true';
        }
    }
    window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ = class extends AbstractDesignerDefinition {
        getBaseInfo() { return {compName: '旧远程文本', compKey: '${remoteType}', categorize: 'info', width: 240, height: 80, source: 'remote'}; }
        getController() { return RemoteTextController; }
        getInitConfig() { return window.DATAVISOOL_ENV.definitions.BaseText.getInitConfig(); }
        getChartImg() { return window.DATAVISOOL_ENV.definitions.BaseText.getChartImg(); }
    };
})();`;

test.setTimeout(60_000);

for (const mode of ['edit', 'preview', 'release'] as const) {
    test(`旧项目字体、动态脚本和远程组件在 ${mode} 场景加载并释放会话资源`, async ({page}) => {
        const requests: string[] = [];
        await page.addInitScript(() => {
            localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
            localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({id: 'resource-fixture', username: 'tester', token: 'fixture-token', roles: ['ROLE_USER']}));
        });
        await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
        await page.route('**/fixture-assets/**', route => {
            const pathname = new URL(route.request().url()).pathname;
            if (pathname === fontUrl) return route.fulfill({contentType: 'font/ttf', body: fontBytes});
            if (pathname === remoteUrl) return route.fulfill({contentType: 'text/javascript', body: remoteScript});
            if (pathname === scriptUrl) return route.fulfill({contentType: 'text/javascript', body: 'globalThis.__migrationResourceScriptRuns = (globalThis.__migrationResourceScriptRuns || 0) + 1;'});
            return route.abort();
        });
        await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => {
            const url = new URL(route.request().url());
            requests.push(url.pathname + url.search);
            let data: unknown = [];
            if (url.pathname === '/api/assets/session') data = true;
            else if (url.pathname.startsWith('/api/project/getProjectData/')) {
                data = {id: 'resource-fixture', name: '旧资源项目', dataJson: JSON.stringify(legacyProject)};
            } else if (url.pathname === '/api/project/update') {
                data = true;
            } else if (url.pathname === '/api/font/list') {
                data = [{name: fontName, url: fontUrl}];
            } else if (url.pathname === '/api/dynamicScript/list') {
                data = [{url: scriptUrl}];
            } else if (url.pathname === '/api/remote/component/list') {
                data = [{id: 'remote-resource-fixture', url: remoteUrl}];
            } else if (url.pathname.startsWith('/api/release/getReleaseInfo/')) {
                data = {encrypt: false};
            } else if (url.pathname === '/api/release/getReleaseData') {
                data = {
                    name: '旧资源发布项目',
                    dataJson: JSON.stringify({
                        projectJson: JSON.stringify(legacyProject),
                        fonts: [{name: fontName, value: fontUrl.slice(1)}],
                        dynamicScripts: [{value: scriptUrl.slice(1)}],
                        components: [{value: remoteUrl.slice(1)}],
                    }),
                };
            }
            return route.fulfill({json: {code: 200, msg: '', data}});
        });

        const path = mode === 'edit' ? '/designer?id=resource-fixture'
            : mode === 'preview' ? '/preview?id=resource-fixture' : `/release/${Buffer.from('resource-fixture').toString('base64')}`;
        await page.goto(path);
        await expect(page.locator('.base-text-component')).toHaveText('旧项目资源兼容', {timeout: 20_000});
        if (mode === 'release') expect(requests).not.toContain('/api/assets/session');
        else {
            expect(requests).toContain('/api/assets/session');
            expect(requests.indexOf('/api/assets/session')).toBeLessThan(requests.indexOf('/api/font/list'));
        }
        if (mode !== 'edit') await expect(page.locator('.base-text-component')).toHaveAttribute('data-live-data', 'true');
        await expect.poll(() => page.evaluate(name => Array.from(document.fonts).some(font => font.family.includes(name) && font.status === 'loaded'), fontName)).toBe(true);
        await expect(page.locator('.base-text-component')).toHaveCSS('font-family', fontName);
        await expect.poll(() => page.evaluate(() => (globalThis as any).__migrationResourceScriptRuns)).toBe(1);
        await expect(page.locator(`script[src$="${scriptUrl}"]`)).toHaveCount(1);
        if (mode === 'release') {
            expect(requests.some(url => url.startsWith('/api/release/getReleaseData'))).toBe(true);
            expect(requests.some(url => url.startsWith('/api/project/getProjectData/') || url.startsWith('/api/font/list') || url.startsWith('/api/dynamicScript/list') || url.startsWith('/api/remote/component/list'))).toBe(false);
        } else {
            expect(requests).toContain('/api/project/getProjectData/resource-fixture');
            expect(requests).toContain('/api/font/list');
            expect(requests).toContain('/api/dynamicScript/list?projectId=resource-fixture');
            expect(requests).toContain('/api/remote/component/list');
        }

        await page.evaluate(async () => {
            const applicationModule = '/src/bootstrap/startApplication.ts';
            const {startApplication} = await import(/* @vite-ignore */ applicationModule);
            await (await startApplication()).get('router').navigate('/home/console');
        });
        await expect(page.locator('.base-text-component')).toHaveCount(0);
        await expect(page.locator(`script[src$="${scriptUrl}"]`)).toHaveCount(0);
        await expect.poll(() => page.evaluate(name => Array.from(document.fonts).some(font => font.family.includes(name)), fontName)).toBe(false);
        expect(await page.evaluate(() => (globalThis as any).__migrationResourceScriptRuns)).toBe(1);
    });
}

test('并行会话共用远程脚本，最后一个会话关闭时释放脚本和资源地址', async ({page}) => {
    await page.addInitScript(() => localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
        id: 'resource-fixture', token: 'fixture-token', roles: ['ROLE_USER'],
    })));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => {
        const {pathname} = new URL(route.request().url());
        let data: unknown = [];
        if (pathname === '/api/assets/session') data = true;
        else if (pathname.startsWith('/api/project/getProjectData/'))
            data = {id: pathname.split('/').at(-1), name: '共享资源项目', dataJson: JSON.stringify({canvasManager: {width: 840, height: 480}})};
        else if (pathname === '/api/remote/component/list')
            data = [{id: 'remote-resource-fixture', url: remoteUrl}];
        return route.fulfill({json: {code: 200, msg: '', data}});
    });
    await page.route(`**${remoteUrl}`, route => route.fulfill({
        contentType: 'text/javascript',
        body: `window.__sharedRemoteScriptRuns = (window.__sharedRemoteScriptRuns || 0) + 1; ${remoteScript}`,
    }));
    await page.goto('/login');
    const result = await page.evaluate(async type => {
        const applicationModule = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ applicationModule);
        const application = await startApplication();
        application.get('session').setUserInfo({
            id: 'shared-resource-fixture', username: 'tester', token: 'fixture-token', roles: ['ROLE_USER'],
        });
        const create = await application.get('previewProjectLoader').prepare();
        const first = create();
        const second = create();
        await Promise.all([first.load('first-remote-owner'), second.load('second-remote-owner')]);
        const paths = [first.readRemoteComponentPaths()[type], second.readRemoteComponentPaths()[type]];
        const script = document.querySelector('script[data-datavisool-remote-base-url]');
        const base = () => window.__DATAVISOOL_REMOTE_COMPONENT_BASE_URL_MAP__?.['migration-remote.js'];
        const initialBase = base();
        first.close();
        const surviving = script?.isConnected && base() === initialBase;
        second.close();
        return {paths, surviving, removed: !script?.isConnected && base() === undefined,
            runs: (window as Window & {__sharedRemoteScriptRuns?: number}).__sharedRemoteScriptRuns};
    }, remoteType);
    expect(result.paths).toEqual([remoteUrl, remoteUrl]);
    expect(result.surviving).toBe(true);
    expect(result.removed).toBe(true);
    expect(result.runs).toBe(1);
});
