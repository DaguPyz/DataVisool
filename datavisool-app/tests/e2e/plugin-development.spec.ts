/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {expect, test} from '@playwright/test';
import {execFile, spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {SourceMap} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';

const cli = fileURLToPath(new URL('../../../datavisool-cli/bin/index.js', import.meta.url));

test('开发模式命中 TS 断点，保存后替换分块，并隔离三种失败', async ({page, context}) => {
    test.setTimeout(90_000);
    const temp = await mkdtemp(join(tmpdir(), 'datavisool-dev-test-'));
    const project = join(temp, 'panel');
    await promisify(execFile)(process.execPath, [cli, 'plugin', 'create', 'sample.panel', project, '-t', 'workbench']);
    const remoteOrigin = 'https://app.example.test';
    const server = spawn(process.execPath, [cli, 'plugin', 'dev', '--port', '0', '--origin', remoteOrigin],
        {cwd: project, stdio: ['ignore', 'pipe', 'pipe']});
    const exit = once(server, 'exit');
    server.stderr.resume();
    try {
        const address = await new Promise<string>((resolve, reject) => {
            const lines = createInterface({input: server.stdout});
            lines.on('line', line => {
                const match = /^开发地址：(http:\/\/127\.0\.0\.1:\d+)$/.exec(line);
                if (match) resolve(match[1]);
            });
            server.once('error', reject);
            server.once('exit', code => reject(Error('plugin dev exited: ' + code)));
        });
        const preflight = await page.request.fetch(address, {method: 'OPTIONS', headers: {
            Origin: remoteOrigin, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Private-Network': 'true',
        }});
        expect(preflight.status()).toBe(204);
        expect(preflight.headers()['access-control-allow-origin']).toBe(remoteOrigin);
        expect(preflight.headers()['access-control-allow-private-network']).toBe('true');
        expect((await page.request.get(address, {headers: {Origin: 'https://other.example.test'}})).status()).toBe(403);
        const state = async () => (await page.request.get(address)).json();
        await expect.poll(async () => (await state()).state).toBe('ready');
        const first = await state();
        const entryURL = new URL(first.entryUrl, address).href;
        const entry = join(project, 'src/entry.ts');
        const source = await readFile(entry, 'utf8');
        const map = new SourceMap(await (await page.request.get(entryURL + '.map')).json());
        const generated = (await (await page.request.get(entryURL)).text()).split('\n');
        const target = source.split('\n').findIndex(line => line.includes('const listeners ='));
        let breakpoint: {lineNumber: number; columnNumber: number} | undefined;
        for (let lineNumber = 0; lineNumber < generated.length && !breakpoint; lineNumber++) {
            for (let columnNumber = 0; columnNumber < generated[lineNumber].length; columnNumber++) {
                const point = map.findEntry(lineNumber, columnNumber);
                if (point.originalSource?.endsWith('/src/entry.ts') && point.originalLine === target) {
                    breakpoint = {lineNumber, columnNumber};
                    break;
                }
            }
        }
        expect(breakpoint).toBeDefined();
        await page.addInitScript(() => {
            localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
            localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
                id: 'dev', username: 'developer', token: 'test', roles: ['ROLE_SYSTEM_ADMIN'],
            }));
        });
        await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => route.fulfill({json: {code: 200, msg: '', data: []}}));
        await page.goto('/home/setting');
        await page.getByRole('menuitem', {name: '开发模式', exact: true}).click();
        await page.getByLabel('本机开发地址').fill(address);
        const cdp = await context.newCDPSession(page);
        await cdp.send('Debugger.enable');
        const {breakpointId} = await cdp.send('Debugger.setBreakpointByUrl', {url: entryURL, ...breakpoint!});
        const paused = new Promise<string[]>((resolve, reject) => cdp.once('Debugger.paused', async event => {
            try {
                await cdp.send('Debugger.resume');
                resolve(event.hitBreakpoints ?? []);
            } catch (error) { reject(error); }
        }));
        await page.getByRole('button', {name: '连接', exact: true}).click();
        expect(await paused).toContain(breakpointId);
        await cdp.detach();
        await expect(page.getByRole('status')).toContainText('已激活');
        await page.getByRole('menuitem', {name: '天气面板', exact: true}).click();
        const heading = page.getByRole('heading', {name: '天气面板', exact: true});
        await expect(heading).toBeVisible();
        const documentId = await page.evaluate(() => performance.timeOrigin);
        const view = join(project, 'src/WeatherPanel.tsx');
        const viewSource = await readFile(view, 'utf8');
        await writeFile(view, viewSource.replace('<h1>天气面板</h1>', '<h1>天气面板 v2</h1>'));
        const updated = page.getByRole('heading', {name: '天气面板 v2'});
        await expect(updated).toBeVisible();
        const second = await state();
        expect(second.buildId).not.toBe(first.buildId);
        expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentId);
        await writeFile(view, 'export default function (');
        await expect.poll(async () => (await state()).state).toBe('error');
        await expect(updated).toBeVisible();
        await writeFile(entry, 'throw Error("dev import fault");\n' + source);
        await writeFile(view, viewSource);
        await expect(page.getByText(/dev import fault/).first()).toBeVisible();
        await expect(updated).toBeVisible();
        await writeFile(entry, source.replace('context.onStop(page);', 'throw Error("dev activation fault");'));
        await expect(page.getByText(/dev activation fault/).first()).toBeVisible();
        await expect(updated).toHaveCount(0);
        await writeFile(entry, source);
        await expect(heading).toBeVisible();
        await expect(page.getByRole('menuitem', {name: '天气面板'})).toHaveCount(1);
        await page.getByRole('menuitem', {name: '设置', exact: true}).click();
        await page.getByRole('menuitem', {name: '开发模式', exact: true}).click();
        await page.getByRole('button', {name: '断开连接'}).click();
        await expect(page.getByRole('menuitem', {name: '天气面板'})).toHaveCount(0);
    } finally {
        server.kill('SIGTERM');
        await exit;
        await rm(temp, {recursive: true, force: true});
    }
});
