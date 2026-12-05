/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {tmpdir} from 'node:os';
import {promisify} from 'node:util';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {expect, test, type Page} from '@playwright/test';
import type {PluginManifest} from '@datavisool/sdk/plugin-package';
import type {Visloom} from '../../src/visloom/Visloom';

const fixtures = new URL('../../../script/verification/fixtures/plugin-package/', import.meta.url);
const base = '/api/app-plugins';
const backend = process.env.DATAVISOOL_SERVER_DEV_TARGET ?? '';
const password = process.env.DATAVISOOL_E2E_PASSWORD;
const isolated = process.env.DATAVISOOL_E2E_ALLOW_WRITES === 'isolated'
    && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(backend) && !!password;

async function install(page: Page, sample: string) {
    const temp = await mkdtemp(join(tmpdir(), 'app-plugin-install-'));
    const project = join(temp, sample);
    const cli = fileURLToPath(new URL('../../../datavisool-cli/bin/index.js', import.meta.url));
    const template = {'sales-chart': 'component', 'weather-panel': 'workbench', 'weather-query': 'service'}[sample]!;
    try {
        await promisify(execFile)(process.execPath, [cli, 'plugin', 'create', 'acme.' + sample, project, '-t', template]);
        await promisify(execFile)(process.execPath, [cli, 'plugin', 'build'], {cwd: project});
        const bytes = await readFile(join(project, 'dist', 'acme.' + sample + '-1.0.0.zip'));
        return await page.evaluate(async ({bytes, sample}) => {
            const {startApplication} = await import('/src/bootstrap/startApplication.ts');
            const app: Visloom = await startApplication();
            return app.get('appPluginLoader').install(new File([new Uint8Array(bytes)], sample + '.zip', {type: 'application/zip'}));
        }, {bytes: [...bytes], sample});
    } finally {
        await rm(temp, {recursive: true, force: true});
    }
}

test.use({trace: 'off'});

test.describe('隔离后端应用插件安装', () => {
    test.skip(!isolated, '需要独立的本机后端和系统管理员测试账号');
    test.setTimeout(100_000);

    async function signIn(page: Page) {
        await page.addInitScript(() => localStorage.setItem('datavisool-i18n-locale', 'zh-CN'));
        await page.goto('/login');
        await page.getByLabel('用户名').fill(process.env.DATAVISOOL_E2E_USERNAME || 'admin');
        await page.getByLabel('密码').fill(password!);
        await page.getByRole('button', {name: '登录', exact: true}).click();
        await expect(page).toHaveURL(/\/home\/console$/);
        const token = await page.evaluate(() => JSON.parse(localStorage.getItem('DATAVISOOL_USER_INFO')!).token);
        return {Authorization: 'Bearer ' + token};
    }

    test('已打开的组件库接收销售图表，拖入画布后渲染并可重新打开项目', async ({page}) => {
        await page.setViewportSize({width: 1440, height: 900});
        const headers = await signIn(page);
        const result = await page.request.post('/api/project/create', {headers, data: {
            name: '应用插件拖拽验收', dataJson: JSON.stringify({canvasManager: {width: 1440, height: 900}}),
        }});
        const {data: id, code} = await result.json();
        expect(code).toBe(200);
        let installed = false;
        try {
            await page.goto('/designer?id=' + id);
            const canvas = page.locator('#designer-ds-content');
            await expect(canvas).toBeVisible({timeout: 30_000});
            await page.getByRole('button', {name: '组件库', exact: true}).click();
            const panel = page.locator('.dl-component-list');
            await panel.getByPlaceholder('搜索组件').fill('销售条形图');
            const card = panel.locator('[data-type="SalesChart"]');
            await expect(card).toHaveCount(0);
            const status = await install(page, 'sales-chart');
            installed = true;
            expect(status.state).toBe('active');
            await expect(card).toBeVisible();
            await expect(panel.getByPlaceholder('搜索组件')).toHaveValue('销售条形图');
            const bounds = (await canvas.boundingBox())!;
            const origin = (await card.boundingBox())!;
            await page.mouse.move(origin.x + origin.width / 2, origin.y + origin.height / 2);
            await page.mouse.down();
            await page.mouse.move(bounds.x + bounds.width * .66, bounds.y + bounds.height * .55, {steps: 12});
            await page.mouse.up();
            const chart = canvas.locator('img.sales-chart');
            await expect(chart).toBeVisible();
            await expect(chart).toHaveCSS('width', '160px');
            await expect.poll(() => chart.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(80);
            const saved = page.waitForResponse(response => new URL(response.url()).pathname === '/api/project/update');
            await page.getByRole('button', {name: '更多项目操作'}).click();
            await page.getByRole('menuitem', {name: '保存项目'}).click();
            expect((await (await saved).json()).data).toBe(true);
            await page.reload();
            await expect(chart).toBeVisible({timeout: 30_000});
            await expect.poll(() => chart.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(80);
        } finally {
            if (installed) await page.request.post(base + '/acme.sales-chart/uninstall', {headers});
            await page.request.get('/api/project/del/' + id, {headers});
        }
    });

    test('天气面板先装可打开，查询服务后装和重新启用在原页面生效', async ({page}) => {
        const headers = await signIn(page);
        const installed: string[] = [];
        try {
            const menu = page.getByRole('menuitem', {name: '天气面板'});
            await expect(page.getByRole('menuitem', {name: '控制台', exact: true})).toBeVisible();
            await expect(menu).toHaveCount(0);
            installed.push((await install(page, 'weather-panel')).id);
            await menu.click();
            const query = page.getByRole('button', {name: '查询天气'});
            await expect(query).toBeDisabled();
            const button = await query.elementHandle();
            installed.push((await install(page, 'weather-query')).id);
            await expect(query).toBeEnabled();
            expect(await button!.evaluate(node => node.isConnected)).toBe(true);
            await query.click();
            await expect(page.getByRole('status')).toHaveText('杭州 22°C');
            expect((await (await page.request.post(base + '/acme.weather-query/enabled', {
                headers, data: {enabled: false},
            })).json()).data).toBe(true);
            await page.reload();
            await expect(menu).toHaveAttribute('aria-current', 'page');
            await expect(query).toBeDisabled();
            const enabled = await page.evaluate(async () => {
                const {startApplication} = await import('/src/bootstrap/startApplication.ts');
                const app: Visloom = await startApplication();
                return Promise.all([1, 2].map(() => app.get('appPluginLoader').enable('acme.weather-query')));
            });
            expect(enabled.map(status => status.state)).toEqual(['active', 'active']);
            await query.click();
            await expect(page.getByRole('status')).toHaveText('杭州 22°C');
        } finally {
            for (const id of installed.reverse()) await page.request.post(base + '/' + id + '/uninstall', {headers});
        }
    });
});

test('匿名恢复隔离入口、激活失败，并由 Visloom 唤醒等待依赖的插件', async ({page}) => {
    const manifest = JSON.parse(await readFile(new URL('weather-query/manifest.json', fixtures), 'utf8'));
    const samples: Record<string, {source: string; overrides?: Partial<PluginManifest>}> = {
        missing: {source: ''},
        foreign: {source: ''},
        broken: {source: 'export function activate() { throw Error("activation fault"); }'},
        waits: {source: 'export function activate(ctx) {ctx.get("fixture.service");}', overrides: {requires: ['fixture.service']}},
        provider: {source: 'export function activate(ctx) {ctx.provide("fixture.service", {});}', overrides: {provides: ['fixture.service']}},
    };
    const records = Object.entries(samples).map(([id, {overrides}]) => ({
        manifest: {...manifest, provides: [], id, ...overrides},
        entryUrl: id === 'foreign' ? 'https://invalid.example/plugin.js' : '/static/app-plugins/' + id + '/1.0.0/entry.js',
    }));
    await page.route('**/static/app-plugins/**', route => {
        const id = new URL(route.request().url()).pathname.split('/')[3];
        return route.fulfill({status: id === 'missing' ? 404 : 200, body: samples[id].source, contentType: 'text/javascript'});
    });
    const provider = records.find(record => record.manifest.id === 'provider')!;
    await page.route('**/api/app-plugins/provider/enabled', route => route.fulfill({json: {code: 200, msg: '', data: true}}));
    await page.route('**/api/app-plugins/provider/detail', route => route.fulfill({
        json: {code: 200, msg: '', data: {...provider, enabled: true}},
    }));
    await page.route('**/api/app-plugins/enabled', route => {
        expect(route.request().headers().authorization).toBeUndefined();
        return route.fulfill({json: {code: 200, msg: '', data: records.filter(record => record !== provider)}});
    });
    await page.goto('/login');
    const status = await page.evaluate(async () => {
        const {startApplication} = await import('/src/bootstrap/startApplication.ts');
        const app: Visloom = await startApplication();
        const loader = app.get('appPluginLoader');
        const waiting = app.getPluginStatus('waits');
        await loader.enable('provider');
        return {
            waiting, missing: loader.getEntryError('missing')?.message, missingRuntime: app.getPluginStatus('missing')?.state,
            foreign: loader.getEntryError('foreign')?.message, broken: app.getPluginStatus('broken')?.state, brokenEntry: loader.getEntryError('broken')?.message,
            consumer: app.getPluginStatus('waits')?.state, provider: app.getPluginStatus('provider')?.state,
        };
    });
    expect(status).toEqual({
        waiting: {id: 'waits', version: '1.0.0', state: 'waiting', missingRequires: ['fixture.service']},
        missing: expect.stringContaining('入口加载失败'), missingRuntime: undefined,
        foreign: expect.stringContaining('同源'), broken: 'failed', brokenEntry: undefined, consumer: 'active', provider: 'active',
    });
    await expect(page.getByRole('textbox', {name: /用户名|Username/})).toBeVisible();
});

test('已启用列表暂时不可用时仍可启动内置应用', async ({page}) => {
    await page.route('**/api/app-plugins/enabled', route => route.fulfill({
        status: 503, json: {code: 503, msg: '暂不可用'},
    }));
    await page.goto('/login');
    const state = await page.evaluate(async () => {
        const {startApplication} = await import('/src/bootstrap/startApplication.ts');
        const app: Visloom = await startApplication();
        return app.getPluginStatus('app-plugin-loader')?.state;
    });
    expect(state).toBe('active');
    await expect(page.getByRole('textbox', {name: /用户名|Username/})).toBeVisible();
});
