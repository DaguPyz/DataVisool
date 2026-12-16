/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {expect, test} from '@playwright/test';
import {editor, login, open, setup} from './editor-dock/support';
import {listenHttp} from './fixtures/local-transports';
import {responseData} from './fixtures/project-transfer';
import type {AgentConnection} from '@datavisool/sdk/plugin/contracts/agent';

setup();
test.use({launchOptions:{ignoreDefaultArgs:['--hide-scrollbars']}});

test('添加型号后刷新仍保留参数，Agent 工作台用所选连接和型号发起请求', async ({page}) => {
    const received: {model: string; temperature: number}[] = [];
    const fixture = await listenHttp((req, res) => {
        if (req.method === 'GET' && req.url === '/v1/models') {
            res.writeHead(req.headers.authorization === 'Bearer test-key' ? 200 : 401, {'Content-Type':'application/json'});
            res.end(JSON.stringify({data: [{id:'deepseek-v4-flash'}, {id:'account-specific'}]}));
            return;
        }
        let body = '';
        req.on('data', data => body += data);
        req.on('end', () => {
            const {model, temperature, stream} = JSON.parse(body);
            received.push({model, temperature});
            const message = {role:'assistant', content:'已收到型号验证请求'};
            const usage = {prompt_tokens:3, completion_tokens:2, total_tokens:5};
            if (stream) {
                res.writeHead(200, {'Content-Type':'text/event-stream'});
                for (const [delta, finish_reason] of [[message, null], [{}, 'stop']]) {
                    const chunk = {id:'local', model, choices:[{index:0, delta, finish_reason}], usage};
                    res.write('data: ' + JSON.stringify(chunk) + '\n\n');
                }
                res.end('data: [DONE]\n\n');
            } else {
                res.writeHead(200, {'Content-Type':'application/json'});
                res.end(JSON.stringify({id:'local', model, choices:[{index:0, message, finish_reason:'stop'}], usage}));
            }
        });
    });
    let headers: Record<string,string> = {};
    const ids: string[] = [];
    try {
        headers = await login(page);
        const name = '本地 DeepSeek';
        for (let i = 1; i <= 18; i++) {
            const id = await responseData<string>(await page.request.post('/api/aiModel/create', {headers, data:{
                name: i === 18 ? name : '测试连接 ' + i, provider:'deepseek', baseUrl:fixture.origin + '/v1',
                apiKey:'test-key', enabled:1, variants:[],
            }}));
            ids.push(String(id));
        }
        await page.setViewportSize({width:1680, height:928});
        await page.goto('/home/aiModel');
        const details = page.locator('main article');
        const search = page.getByPlaceholder('搜索连接或型号');
        await expect(details.getByRole('heading', {name})).toBeVisible();
        await page.locator('.home-route-inner').evaluate(async el => {
            await Promise.allSettled(el.getAnimations().map(animation => animation.finished));
        });
        const connections = page.locator('main aside').getByText('我的连接', {exact:false}).first().locator('..');
        const initial = await search.boundingBox();
        await connections.hover();
        await page.mouse.wheel(0, 2000);
        await expect.poll(() => connections.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
        expect(await search.boundingBox()).toEqual(initial);
        expect(await page.locator('.home-route').evaluate(el => el.scrollHeight - el.clientHeight)).toBe(0);
        expect(await details.evaluate(el => el.scrollTop)).toBe(0);
        await details.getByText('添加型号').click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        await expect(dialog.locator('datalist option')).toHaveCount(2);
        await expect(dialog.locator('datalist option').last()).toHaveAttribute('value','account-specific');
        const center = async () => {
            const box = (await details.boundingBox())!;
            const form = (await dialog.boundingBox())!;
            expect(Math.abs(form.x + form.width / 2 - box.x - box.width / 2)).toBeLessThan(1);
            expect(Math.abs(form.y + form.height / 2 - box.y - box.height / 2)).toBeLessThan(1);
            expect(form.y + form.height).toBeLessThanOrEqual(page.viewportSize()!.height);
        };
        await center();
        await page.screenshot({path:test.info().outputPath('add-model.png'), animations:'disabled'});
        await dialog.getByLabel('模型 ID').fill('deepseek-v4-flash');
        await expect(dialog.getByLabel('显示名称')).toHaveValue('DeepSeek-V4-Flash');
        await dialog.getByLabel('显示名称').fill('本地验证型号');
        await dialog.getByText('高级参数').click();
        await dialog.getByLabel('上下文窗口').fill('128000');
        await dialog.getByLabel('最大输出 Token').fill('4096');
        await dialog.getByLabel('Temperature').fill('0.3');
        await page.setViewportSize({width:1280, height:720});
        await center();
        const updated = page.waitForResponse(r => r.url().endsWith('/api/aiModel/update'));
        await dialog.getByRole('button', {name:'保存'}).click();
        expect(await responseData(await updated)).toBe(true);
        await expect(dialog).toBeHidden();
        await expect(details.getByRole('table')).toContainText('本地验证型号');
        await page.reload();
        await expect(details.getByRole('table')).toContainText('deepseek-v4-flash');
        await page.screenshot({path:test.info().outputPath('saved-model.png'), animations:'disabled'});
        const list = await responseData<AgentConnection[]>(await page.request.get('/api/aiModel/configuredList', {headers}));
        expect(list.find(row => row.id === ids.at(-1))?.variants).toMatchObject([{
            modelId:'deepseek-v4-flash', displayName:'本地验证型号', contextWindow:128000,
            maxTokens:4096, temperature:0.3, enabled:true,
        }]);
        await editor(page, headers);
        await open(page,'Agent 工作台');
        const workbench = page.locator('.agent-workbench');
        await workbench.locator('.aw-model').click();
        await workbench.getByRole('button', {name:/本地验证型号/}).click();
        await expect(workbench.locator('.aw-model')).toHaveText('本地验证型号 · ' + name);
        await workbench.locator('textarea').fill('请确认型号');
        const submitted = page.waitForResponse(r => r.url().endsWith('/api/aiDriven/task/submit'));
        await workbench.getByRole('button', {name:'发送', exact:true}).click();
        await responseData(await submitted);
        await expect(workbench.locator('.aw-messages')).toContainText('已收到型号验证请求', {timeout:20000});
        const fork = workbench.getByRole('button', {name:'从此处分叉'});
        await expect(fork).toHaveCount(1);
        expect(received).toEqual([{model:'deepseek-v4-flash', temperature:0.3}]);
        await page.screenshot({path:test.info().outputPath('agent-reply.png'), animations:'disabled'});
        const forked = page.waitForResponse(r => r.url().endsWith('/api/aiDriven/thread/fork'));
        await fork.click();
        expect(await responseData(await forked)).toHaveProperty('threadId');
    } finally {
        await fixture.close();
        if (ids.length) await page.request.post('/api/aiModel/batchDel', {headers, data:ids});
    }
});
