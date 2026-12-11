/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {expect, test, type Page} from '@playwright/test';
import {execFile} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';

const backend = process.env.DATAVISOOL_SERVER_DEV_TARGET ?? '';
const password = process.env.DATAVISOOL_E2E_PASSWORD;
const isolated = process.env.DATAVISOOL_E2E_ALLOW_WRITES === 'isolated' && !!password &&
    /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(backend);
const cli = fileURLToPath(new URL('../../../datavisool-cli/bin/index.js', import.meta.url));
const exec = promisify(execFile);

async function sample(root: string, id: string, template: string, name: string, changes = {}, entry?: string) {
    const dir = join(root, id);
    await exec(process.execPath, [cli, 'plugin', 'create', id, dir, '-t', template, '--name', name]);
    const manifest = join(dir, 'manifest.json');
    await writeFile(manifest, JSON.stringify({...JSON.parse(await readFile(manifest, 'utf8')), ...changes}));
    if (entry) await writeFile(join(dir, 'src/entry.ts'), entry);
    await exec(process.execPath, [cli, 'plugin', 'build'], {cwd: dir});
    return join(dir, 'dist', id + '-1.0.0.zip');
}
const row = (page: Page, id: string) => page.getByRole('row').filter({has: page.getByText(id, {exact: true})});
const detail = (page: Page) => page.getByRole('dialog');
const open = (page: Page, id: string) => row(page, id).getByRole('button').click();
const close = (page: Page) => detail(page).getByRole('button', {name: '关闭', exact: true}).click();

test.use({trace: 'off'});

test('插件卡片显示自定义图标和停用插件的包内图片，图片损坏时收起标识', async ({page}) => {
    const samples = [
        {id: 'demo.image-logo', name: '图片标识示例', logo: {type: 'image', src: './assets/中文 标识.svg'}},
        {id: 'demo.icon-logo', name: '图标标识示例', logo: {type: 'icon', name: 'IconChartScreen'}},
        {id: 'demo.broken-logo', name: '图片不可用示例', logo: {type: 'image', src: './assets/missing.svg'}},
        {id: 'demo.no-logo', name: '未配置标识示例', logo: undefined},
    ];
    const packagePath = (id: string) => '/static/app-plugins/' + id + '/1.0.0/';
    const records = samples.map(({id, name, logo}) => ({
        pluginId: id, pluginVersion: '1.0.0', enabled: false, createTime: '2026-12-05T08:00:00',
        entryUrl: packagePath(id) + 'esm/view/entry.js',
        manifest: {protocolVersion: 1, id, name, logo, category: 'service', version: '1.0.0', sdk: '^0.1.1',
            entry: './esm/view/entry.js', requires: [], runtimeRequires: [], provides: []},
    }));
    await page.addInitScript(() => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('datavisool-plugin-view', 'cards');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({id: 'tester', username: 'user', token: 'test', roles: ['ROLE_SYSTEM_ADMIN']}));
    });
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => route.fulfill({json: {
        code: 200, msg: '', data: new URL(route.request().url()).pathname === '/api/app-plugins' ? records : [],
    }}));
    const image = await readFile(new URL('../../../script/verification/fixtures/plugin-package/sales-chart/esm/bars.svg', import.meta.url));
    let brokenImageRequests = 0;
    let entryRequests = 0;
    await page.route('**/static/app-plugins/**', route => {
        const path = decodeURIComponent(new URL(route.request().url()).pathname);
        if (path === packagePath(samples[0].id) + 'assets/中文 标识.svg') return route.fulfill({body: image, contentType: 'image/svg+xml'});
        if (path === packagePath(samples[2].id) + 'assets/missing.svg') brokenImageRequests++;
        if (path.endsWith('/entry.js')) entryRequests++;
        return route.fulfill({status: 404});
    });
    await page.goto('/home/plugins');
    const card = (name: string) => page.getByRole('article').filter({has: page.getByRole('heading', {name, exact: true})});
    const logoImage = card(samples[0].name).locator('img');
    await expect(logoImage).toBeVisible();
    await expect.poll(() => logoImage.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(80);
    await expect(card(samples[0].name).getByText('未激活', {exact: true})).toBeVisible();
    await expect(card(samples[1].name).locator('svg')).toBeVisible();
    await expect.poll(() => brokenImageRequests).toBe(1);
    await expect(card(samples[2].name).locator('img, svg')).toHaveCount(0);
    await expect(card(samples[3].name).getByRole('heading')).toBeVisible();
    await expect(card(samples[3].name).locator('img, svg')).toHaveCount(0);
    expect(entryRequests).toBe(0);

    await page.getByLabel('搜索插件').fill('plugin-management');
    const builtinCard = card('插件管理');
    await expect(builtinCard.locator('svg')).toBeVisible();
    await builtinCard.getByRole('button', {name: '插件管理', exact: true}).click();
    await expect(detail(page)).toBeVisible();
    await expect(detail(page).locator('header > div').locator('img, svg')).toHaveCount(0);
    await close(page);
    await page.getByRole('button', {name: '列表视图'}).click();
    await expect(row(page, 'plugin-management')).toBeVisible();
    await expect(row(page, 'plugin-management').locator('img, svg')).toHaveCount(0);
});

test('管理页组合筛选、详情、等待唤醒、失败重试和持久安装操作', async ({page}) => {
    test.skip(!isolated, '需要隔离后端和系统管理员账号');
    test.setTimeout(150_000);
    const temp = await mkdtemp(join(tmpdir(), 'datavisool-managed-'));
    const service = 'e2e.weather-query', panel = 'e2e.weather-panel', consumer = 'e2e.weather-client', faulty = 'e2e.retry';
    const base = '/api/app-plugins/';
    let headers: Record<string, string> | undefined;
    try {
        const queryZIP = await sample(temp, service, 'service', '天气查询');
        const panelZIP = await sample(temp, panel, 'workbench', '天气面板');
        const clientZIP = await sample(temp, consumer, 'blank', '天气订阅', {requires: ['acme.weatherQuery']});
        const failZIP = await sample(temp, faulty, 'blank', '重试示例', {},
            'let first = true; export function activate() { if(first) {first = false; throw Error("首次激活失败");} }');
        await page.addInitScript(() => localStorage.setItem('datavisool-i18n-locale', 'zh-CN'));
        await page.goto('/login');
        await page.getByLabel('用户名').fill(process.env.DATAVISOOL_E2E_USERNAME || 'admin');
        await page.getByLabel('密码').fill(password!);
        await page.getByRole('button', {name: '登录', exact: true}).click();
        await page.getByRole('menuitem', {name: '插件管理'}).click();
        headers = {Authorization: 'Bearer ' + await page.evaluate(() => JSON.parse(localStorage.getItem('DATAVISOOL_USER_INFO')!).token)};
        const record = async (id: string) => (await (await page.request.get(base + id + '/detail', {headers})).json()).data;
        const upload = (zip: string) => page.locator('input[type=file][aria-label="上传插件"]').setInputFiles(zip);
        const filter = async (label: string, choice: string) => {
            await page.getByLabel(label, {exact: true}).click();
            await page.getByRole('option', {name: choice, exact: true}).click();
        };

        await page.getByLabel('搜索插件').fill('plugin-management');
        await open(page, 'plugin-management');
        await expect(detail(page)).toContainText('随应用启动');
        await expect(detail(page).getByRole('button', {name: '卸载', exact: true})).toHaveCount(0);
        await close(page);
        await page.getByLabel('搜索插件').fill('e2e.');
        await upload(clientZIP);
        await expect(row(page, consumer)).toContainText('等待依赖');
        await expect(row(page, consumer)).toContainText('acme.weatherQuery');
        expect((await record(consumer)).enabled).toBe(true);
        await upload(panelZIP);
        await expect(row(page, panel)).toContainText('已激活');
        await upload(queryZIP);
        await expect(row(page, consumer)).toContainText('已激活');
        await filter('分类', '应用服务');
        await filter('来源', '脚手架安装');
        await filter('当前运行状态', '已激活');
        await expect(page.locator('tbody tr')).toHaveCount(1);
        await open(page, service);
        await expect(detail(page)).toContainText(consumer);
        await expect(detail(page)).toContainText(panel);
        const created = (await record(service)).createTime;
        await expect(detail(page)).toContainText(created.replace('T', ' '));
        await expect(detail(page)).toContainText('^0.1.1');
        await detail(page).getByRole('button', {name: '停用', exact: true}).click();
        await expect(detail(page).getByRole('alert')).toContainText(consumer);
        await detail(page).getByRole('button', {name: '卸载', exact: true}).click();
        await detail(page).getByRole('button', {name: '确认卸载'}).click();
        await expect(detail(page).getByRole('alert')).toContainText(consumer);
        expect((await record(service)).enabled).toBe(true);
        await close(page);
        await filter('分类', '全部');
        await filter('当前运行状态', '全部');
        await open(page, consumer);
        await detail(page).getByRole('button', {name: '卸载', exact: true}).click();
        await detail(page).getByRole('button', {name: '确认卸载'}).click();
        await expect(row(page, consumer)).toHaveCount(0);
        await open(page, service);
        await detail(page).getByRole('button', {name: '停用', exact: true}).click();
        await expect(detail(page)).toContainText('已停用');
        await expect(detail(page)).toContainText('未激活');
        expect((await record(service)).enabled).toBe(false);
        const dir = join(temp, service);
        const manifest = join(dir, 'manifest.json');
        await writeFile(manifest, JSON.stringify({...JSON.parse(await readFile(manifest, 'utf8')), version: '1.1.0'}));
        const entry = join(dir, 'src/entry.ts');
        await writeFile(entry, (await readFile(entry, 'utf8')).replace('22°C', '28°C'));
        await exec(process.execPath, [cli, 'plugin', 'build'], {cwd: dir});
        await detail(page).locator('input[type=file]').setInputFiles(join(dir, 'dist', service + '-1.1.0.zip'));
        await expect(detail(page)).toContainText('1.1.0');
        expect((await record(service)).enabled).toBe(false);
        expect((await record(service)).createTime).toBe(created);
        await detail(page).getByRole('button', {name: '启用', exact: true}).click();
        await expect(detail(page)).toContainText('已激活');
        await close(page);
        await page.getByRole('menuitem', {name: '天气面板'}).click();
        await page.getByRole('button', {name: '查询天气'}).click();
        await expect(page.getByRole('status')).toHaveText('杭州 28°C');
        await page.reload();
        await page.getByRole('button', {name: '查询天气'}).click();
        await expect(page.getByRole('status')).toHaveText('杭州 28°C');
        await page.getByRole('menuitem', {name: '插件管理'}).click();
        await open(page, service);
        await writeFile(manifest, JSON.stringify({...JSON.parse(await readFile(manifest, 'utf8')), version: '1.2.0'}));
        await writeFile(entry, (await readFile(entry, 'utf8')).replace('28°C', '31°C'));
        await exec(process.execPath, [cli, 'plugin', 'build'], {cwd: dir});
        await detail(page).locator('input[type=file]').setInputFiles(join(dir, 'dist', service + '-1.2.0.zip'));
        await expect(detail(page)).toContainText('1.2.0');
        await expect(detail(page)).toContainText('已激活');
        await close(page);
        await page.getByRole('menuitem', {name: '天气面板'}).click();
        await page.getByRole('button', {name: '查询天气'}).click();
        await expect(page.getByRole('status')).toHaveText('杭州 31°C');
        await page.getByRole('menuitem', {name: '插件管理'}).click();
        await upload(failZIP);
        await expect(row(page, faulty)).toContainText('激活失败');
        await open(page, faulty);
        await expect(detail(page).locator('pre')).toContainText('首次激活失败');
        await detail(page).getByRole('button', {name: '重试激活'}).click();
        await expect(detail(page)).toContainText('已激活');
        await close(page);
        await open(page, service);
        await detail(page).getByRole('button', {name: '卸载', exact: true}).click();
        await detail(page).getByRole('button', {name: '确认卸载'}).click();
        await expect(row(page, service)).toHaveCount(0);
        await page.getByRole('menuitem', {name: '天气面板'}).click();
        await expect(page.getByRole('button', {name: '查询天气'})).toBeDisabled();
    } finally {
        if (headers) {
            for (const id of [consumer, panel, service, faulty]) await page.request.post(base + id + '/uninstall', {headers});
        }
        await rm(temp, {recursive: true, force: true});
    }
});

test('普通用户直达管理页不会读取安装记录', async ({page}) => {
    await page.addInitScript(() => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({id: 'tester', username: 'user', token: 'test', roles: ['ROLE_USER']}));
    });
    let reads = 0;
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => {
        if (new URL(route.request().url()).pathname === '/api/app-plugins') reads++;
        return route.fulfill({json: {code: 200, data: [], msg: ''}});
    });
    await page.goto('/home/plugins');
    await expect(page.getByText('无权访问此页面')).toBeVisible();
    await expect(page.getByRole('menuitem', {name: '插件管理'})).toHaveCount(0);
    expect(reads).toBe(0);
});

test('同 ID 安装记录独立于内置实例，入口可重试，停用写入失败会恢复运行', async ({page}) => {
    await page.setViewportSize({width: 390, height: 844});
    const builtinId = 'app-plugin-loader';
    const externalId = 'sample.transient';
    const builtinDescription = '加载已启用的外部插件，并管理安装、更新和停用。';
    const externalDescription = '提供示例服务，验证安装后可查看插件用途。';
    const base = '/api/app-plugins';
    const records = [builtinId, externalId].map(id => ({
        pluginId: id, pluginVersion: '1.0.0', enabled: true, createTime: '2026-12-05T08:00:00',
        entryUrl: '/static/app-plugins/' + id + '/entry.js',
        manifest: {protocolVersion: 1, id, name: id, category: 'service', version: '1.0.0', sdk: '^0.1.1',
            ...(id === externalId ? {description: externalDescription} : {}),
            entry: './entry.js', requires: [], runtimeRequires: [], provides: []},
    }));
    await page.addInitScript(() => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({id: 'tester', username: 'user', token: 'test', roles: ['ROLE_SYSTEM_ADMIN']}));
    });
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => {
        const path = new URL(route.request().url()).pathname;
        let data: unknown = [];
        if (path === base || path === base + '/enabled') data = records;
        if (path === base + '/' + externalId + '/detail') data = records.find(record => record.pluginId === externalId);
        if (path === base + '/' + builtinId + '/uninstall') { records.shift(); data = true; }
        if (path === base + '/' + externalId + '/enabled') return route.fulfill({json: {code: 500, msg: '写入失败'}});
        return route.fulfill({json: {code: 200, msg: '', data}});
    });
    await page.route('**/static/app-plugins/**', route => {
        const url = new URL(route.request().url());
        const missing = url.pathname.includes(externalId) && !url.searchParams.has('retry');
        return route.fulfill({status: missing ? 404 : 200, contentType: 'text/javascript', body: 'export function activate() {}'});
    });
    await page.goto('/home/plugins');
    await page.getByLabel('搜索插件').fill(builtinId);
    const external = row(page, builtinId).filter({hasText: '脚手架安装'});
    await expect(external).toContainText('激活失败');
    const firstCell = await external.getByRole('cell').first().boundingBox();
    const bounds = await external.boundingBox();
    expect(firstCell!.width).toBeGreaterThan(bounds!.width * .8);
    await external.getByRole('button').click();
    await expect(detail(page)).toContainText('暂无描述');
    await expect(detail(page).locator('pre')).toContainText('插件 ID 已被占用');
    await detail(page).getByRole('button', {name: '卸载', exact: true}).click();
    await detail(page).getByRole('button', {name: '确认卸载'}).click();
    await expect(external).toHaveCount(0);
    await expect(row(page, builtinId)).toContainText('已激活');
    await expect(row(page, builtinId).getByText(builtinDescription)).toBeVisible();
    await page.getByLabel('搜索插件').fill(externalId);
    await expect(row(page, externalId)).toContainText('入口加载失败');
    await expect(row(page, externalId).getByText(externalDescription)).toBeVisible();
    await page.getByRole('button', {name: '卡片视图'}).click();
    const card = page.getByRole('article');
    await expect(card.getByRole('heading', {name: externalId})).toBeVisible();
    await expect(card.getByText(externalDescription)).toBeVisible();
    await expect(card.getByText('入口加载失败')).toBeVisible();
    for (const metadata of ['应用服务', '脚手架安装', 'v1.0.0']) {
        await expect(card.locator('footer').getByText(metadata, {exact: true})).toBeVisible();
    }
    await expect(card.locator('code')).toHaveCount(0);
    await expect(card.getByText('启用设置', {exact: true})).toHaveCount(0);
    await card.getByRole('button', {name: externalId}).click();
    await expect(detail(page).getByText(externalDescription)).toBeVisible();
    await close(page);
    await page.getByRole('button', {name: '列表视图'}).click();
    await expect(row(page, externalId).locator('code')).toHaveText(externalId);
    await open(page, externalId);
    await expect(detail(page).getByText(externalDescription)).toBeVisible();
    await detail(page).getByRole('button', {name: '重试激活'}).click();
    await expect(detail(page)).toContainText('已激活');
    await detail(page).getByRole('button', {name: '停用', exact: true}).click();
    await expect(detail(page).getByRole('alert')).toContainText('写入失败');
    await expect(detail(page)).toContainText('已启用');
    await expect(detail(page)).toContainText('已激活');
});
