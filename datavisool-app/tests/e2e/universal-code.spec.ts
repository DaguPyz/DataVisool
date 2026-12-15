/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Page} from '@playwright/test';
import ProjectDataCodecUtil from '../../src/util/ProjectDataCodecUtil.ts';

const empty = {html: '', css: '', javascript: '', actions: [], events: [], dependencies: []};
const canvasManager = {width: 840, height: 480, adaptationType: 'none'};
const from = 'source:event_click:1';
const to = 'target:action_start:0';
const event = {id: 'event_click', name: '点击设备'};
const action = {id: 'action_start', name: '启动设备'};
const source = {
    ...empty,
    events: [event],
    html: '<button>启动</button>',
    css: 'button{color:rgb(12, 34, 56)}',
    javascript: `
        const button = ctx.container.querySelector('button');
        button.onclick = () => ctx.emit('点击设备', 42);
        button.dataset.origin = self.origin;
        ctx.onResize(size => button.dataset.width = String(size.width));
    `,
};
const target = {
    ...empty,
    actions: [action],
    javascript: `
        ctx.on('启动设备', value => ctx.container.dataset.received = String(value));
        ctx.onDataChange(value => ctx.container.textContent = JSON.stringify(ctx.getData()));
    `,
};
function fixture(first: object = source, second: object = target) {
    const type = 'UniversalCode';
    const layer = {type, width: 320, height: 200, y: 32};
    const input = {id: to, type: 0, name: action.name};
    const output = {id: from, type: 1, name: event.name};
    return {
        canvasManager,
        layerManager: {
            layerHeader: 'source',
            layerTail: 'target',
            layerConfigs: {
                source: {...layer, id: 'source', name: '发送', order: 1, x: 20, next: 'target'},
                target: {...layer, id: 'target', name: '接收', order: 2, x: 380, prev: 'source'},
            },
            elemConfigs: {
                source: {
                    base: {id: 'source', type, name: '发送'},
                    code: first,
                    data: {sourceType: 'static', value: [3, 5]},
                },
                target: {
                    base: {id: 'target', type, name: '接收'},
                    code: second,
                    data: {sourceType: 'static', staticData: {value: [8, 10]}, value: [1]},
                },
            },
        },
        bluePrintManager: [
            {
                pageId: 'main',
                pageName: '主页',
                bpNodeLayoutMap: {
                    source: {id: 'source', type: 'BPLayerNode', position: {x: 40, y: 50}},
                    target: {id: 'target', type: 'BPLayerNode', position: {x: 380, y: 50}},
                },
                bpNodeConfigMap: {
                    source: {id: 'source', type: 'BPLayerNode', name: '发送', enabled: true, input: [], output: [output]},
                    target: {id: 'target', type: 'BPLayerNode', name: '接收', enabled: true, input: [input], output: []},
                },
                bpAPMap: {[from]: [to]},
                bpAPLineMap: {[from]: ['line'], [to]: ['line']},
                bpLines: {line: {id: 'line', startAnchorId: from, endAnchorId: to}},
            },
        ],
    };
}

async function mock(page: Page, project: object) {
    let stored = JSON.stringify(project);
    await page.addInitScript(() => {
        // The session belongs to the app. Component sandbox frames have no storage access.
        if (self !== top) return;
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem(
            'DATAVISOOL_USER_INFO',
            JSON.stringify({
                id: 'code-user',
                username: 'tester',
                token: 'fixture-token',
                roles: ['ROLE_USER'],
            })
        );
    });
    await page.route('**/static/logo/**', (route) => route.fulfill({status: 404}));
    await page.route(
        (url) => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status',
        (route) => {
            const {pathname} = new URL(route.request().url());
            let data: unknown = [];
            if (pathname.startsWith('/api/project/getProjectData/'))
                data = {id: 'code', name: '代码组件', dataJson: stored};
            if (pathname === '/api/project/update') {
                stored = ProjectDataCodecUtil.decompressIfNeeded(route.request().postDataJSON().dataJson);
                data = true;
            }
            if (pathname.startsWith('/api/release/getReleaseInfo/')) data = {encrypt: false};
            if (pathname === '/api/release/getReleaseData')
                data = {name: '代码组件', dataJson: JSON.stringify({projectJson: stored})};
            return route.fulfill({json: {code: 200, msg: '', data}});
        }
    );
    return () => JSON.parse(stored);
}

async function openPanel(page: Page, id = 'source') {
    await page.goto('/designer?id=code');
    const layer = page.locator('#' + id);
    await expect(layer.locator('iframe')).toHaveCount(1, {timeout: 25000});
    await layer.dblclick();
    await page.locator('.datavisool-config-menu').getByRole('button', {name: '代码', exact: true}).click();
    await expect(page.locator('.uc-editor')).toBeVisible();
}

async function save(page: Page) {
    const saved = page.waitForResponse('**/api/project/update');
    await page.getByRole('button', {name: '更多项目操作'}).click();
    await page.getByRole('menuitem', {name: '保存项目'}).click();
    await saved;
}

async function edit(page: Page, tab: string, text: string) {
    await page
        .locator('.uc-editor')
        .getByRole('button', {name: tab === 'JS' ? 'JavaScript' : tab, exact: true})
        .click();
    await page
        .locator('.uc-editor .CodeMirror:visible')
        .evaluate((element, value) => (element as any).CodeMirror.setValue(value), text);
}

test.setTimeout(65000);
test.use({actionTimeout: 10000});

for (const type of ['UniversalCode', 'BaseText']) {
    test(`全局搜索添加 ${type} 后，面板、重做和保存的组件 ID 与图层一致`, async ({page}) => {
        const read = await mock(page, {canvasManager});
        await page.goto('/designer?id=code');
        await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: 25000});
        await page.getByRole('button', {name: '组件库', exact: true}).focus();
        await page.keyboard.press('ControlOrMeta+KeyF');
        await page.getByPlaceholder('请输入图层名、组件名或组件 Key').fill(type);
        await page.locator('.search-layer-component-item').filter({hasText: type}).first().click();
        const node = page.locator(`#designer-ds-content [data-type="${type}"]`);
        await expect(node.locator('[data-layer-transform] > *').first()).toBeAttached();
        const id = await node.evaluate((element) => element.id);
        expect(id).toBeTruthy();
        await node.dblclick();
        await page.locator('.datavisool-config-menu').getByRole('button', {name: '基础', exact: true}).click();
        await expect(page.locator('.component-info-id em')).toHaveText(id);

        await page.getByRole('button', {name: '撤销', exact: true}).click();
        await expect(node).toHaveCount(0);
        await page.getByRole('button', {name: '重做', exact: true}).click();
        await expect(node).toHaveAttribute('id', id);
        await save(page);
        expect(read().layerManager.elemConfigs[id].base).toMatchObject({id, type});
    });
}

test('旧项目空 ID 在预览、发布和编辑时沿用原图层 ID，保存后保留蓝图连线', async ({page}) => {
    const project = fixture();
    project.layerManager.elemConfigs.source.base.id = '';
    const read = await mock(page, project);
    for (const url of ['/preview?id=code', '/release/' + Buffer.from('code').toString('base64')]) {
        await page.goto(url);
        const result = page.frameLocator('#target iframe').locator('#root');
        await expect(result).toHaveText('[8,10]', {timeout: 25000});
        await page.frameLocator('#source iframe').getByRole('button', {name: '启动'}).click();
        await expect(result).toHaveAttribute('data-received', '42');
    }
    await openPanel(page);
    await expect(page.locator('.component-info-id em')).toHaveText('source');
    await save(page);
    const saved = read();
    expect(saved.layerManager.elemConfigs.source.base).toEqual({id: 'source', type: 'UniversalCode', name: '发送'});
    expect(saved.layerManager.elemConfigs.target.base).toEqual(project.layerManager.elemConfigs.target.base);
    expect(saved.bluePrintManager[0].bpLines).toEqual(project.bluePrintManager[0].bpLines);
    await openPanel(page);
    await expect(page.locator('.component-info-id em')).toHaveText('source');
});

test('独立沙箱、蓝图动作和事件、静态取数、数据更新与发布', async ({page}, info) => {
    await mock(page, fixture());
    for (const url of ['/preview?id=code', '/release/' + Buffer.from('code').toString('base64')]) {
        await page.goto(url);
        const button = page.frameLocator('#source iframe').getByRole('button', {name: '启动'});
        const result = page.frameLocator('#target iframe').locator('#root');
        await expect(button).toBeVisible({timeout: 25000});
        await expect(button).toHaveCSS('color', 'rgb(12, 34, 56)');
        await expect(button).toHaveAttribute('data-origin', 'null');
        await expect(result).toHaveText('[8,10]');
        await expect(page.getByRole('alert')).toHaveCount(0);
        await button.click();
        await expect(result).toHaveAttribute('data-received', '42');
        await page.evaluate(() => {
            const env = window.DATAVISOOL_ENV;
            const action = env.definitions.UniversalCode.getActionList().find((item) => item.id === 'updateData')!;
            action.handler(env.currentManager.layerManager.controllers.target, [15, 20]);
        });
        await expect(result).toHaveText('[15,20]');
        if (url.startsWith('/preview')) await page.screenshot({path: info.outputPath('canvas.png')});
        await page.locator('#source').evaluate((node) => {
            node.style.width = '280px';
        });
        await expect(button).toHaveAttribute('data-width', '280');
    }
});

test('接口随实例配置变化，重命名保留连线，删除和撤销同步更新连线索引', async ({page}) => {
    const read = await mock(page, fixture());
    await openPanel(page);
    const panel = page.locator('.uc-editor');
    const query = () =>
        page.evaluate(async () => {
            const {getContext} = await import(/* @vite-ignore */ '/src/visloom/applicationContext.ts');
            const scene = getContext().get('designerSession').readEditingScene();
            const data = scene.blueprints.read().pages[0];
            return {
                source: scene.blueprintNodeMetadata.readNodeInfo('BPLayerNode', 'source'),
                target: scene.blueprintNodeMetadata.readNodeInfo('BPLayerNode', 'target'),
                data,
            };
        });
    const before = await query();
    expect(before.source.output.map((item) => item.name)).toEqual(['组件加载完成时', '点击设备']);
    expect(before.target.output.map((item) => item.name)).toEqual(['组件加载完成时']);
    expect(before.target.input.map((item) => item.name)).toEqual(expect.arrayContaining(['更新组件数据', '启动设备']));
    await panel.getByRole('button', {name: '管理「点击设备」'}).click();
    await page.getByText('重命名', {exact: true}).click();
    await page.getByLabel('事件名称').fill('触发设备');
    await page.getByRole('button', {name: '确认修改'}).click();
    await panel.getByText('应用到画布').click();
    expect((await query()).data.bpNodeConfigMap.source.output.at(-1)).toMatchObject({id: from, name: '触发设备'});
    await panel.getByRole('button', {name: '管理「触发设备」'}).click();
    await page.getByRole('button', {name: '删除接口'}).click();
    await page.getByRole('button', {name: '删除接口'}).click();
    await panel.getByText('应用到画布').click();
    const deleted = (await query()).data;
    expect([deleted.bpLines, deleted.bpAPMap, deleted.bpAPLineMap]).toEqual([{}, {}, {}]);
    await page.evaluate(async () => {
        const {getContext} = await import(/* @vite-ignore */ '/src/visloom/applicationContext.ts');
        getContext().get('editorCanvas').undo();
    });
    const after = await query();
    expect(after.data.bpAPMap[from]).toEqual([to]);
    expect(after.data.bpAPLineMap[to]).toEqual(['line']);
    expect(after.data.bpLines.line.startAnchorId).toEqual(from);
    expect(after.source.output.at(-1).name).toBe('触发设备');
    await save(page);
    expect(read().layerManager.elemConfigs.source.code.javascript).toContain("ctx.emit('触发设备'");
    expect(read().layerManager.elemConfigs.source.code.events).toEqual([{...event, name: '触发设备'}]);
});

test('全屏草稿预览、代码错误、内置库与本地脚本、应用并重开', async ({page}, info) => {
    const read = await mock(page, fixture());
    await openPanel(page);
    const panel = page.locator('.uc-editor');
    await panel.getByText('全屏编辑').click();
    await edit(page, 'JS', 'throw new Error("示例错误")');
    await panel.getByRole('button', {name: '运行预览'}).click();
    await expect(panel.getByRole('alert')).toContainText('示例错误');
    await edit(page, 'HTML', '');
    await edit(
        page,
        'JS',
        `const chart = ctx.libs.echarts.init(ctx.container);
        ctx.onDataChange(values => chart.setOption({animation:false, xAxis: {data:['A','B']}, yAxis:{},
            series:[{type:'bar', data: values}]}));
        ctx.container.dataset.lib = ctx.libs.Sample.name;
        ctx.onDestroy(() => chart.dispose());`
    );
    await panel.getByText('依赖管理').click();
    const deps = page.locator('.uc-settings');
    await deps.getByRole('checkbox', {name: /ECharts/}).check();
    await deps
        .locator('input[type=file]')
        .setInputFiles({
            name: 'Sample.js',
            mimeType: 'text/javascript',
            buffer: Buffer.from('window.Sample = {name:"Local"};'),
        });
    await expect(deps.getByLabel('全局变量名')).toHaveValue('Sample');
    await deps.getByLabel('版本').fill('1.0');
    await deps.getByText('确定').click();
    await panel.getByRole('button', {name: '运行预览'}).click();
    const preview = panel.frameLocator('iframe');
    await expect(preview.locator('#root')).toHaveAttribute('data-lib', 'Local', {timeout: 12000});
    await expect(preview.locator('canvas')).toBeVisible();
    await page.screenshot({path: info.outputPath('editor.png')});
    await expect(page.frameLocator('#source iframe').getByRole('button')).toHaveText('启动');
    await panel.getByText('应用到画布').click();
    await expect(page.frameLocator('#source iframe').locator('canvas')).toBeVisible();
    await save(page);
    const code = read().layerManager.elemConfigs.source.code;
    expect(code.dependencies).toMatchObject([{name: 'echarts'}, {name: 'Sample', version: '1.0'}]);
    await page.goto('/preview?id=code');
    await expect(page.frameLocator('#source iframe').locator('canvas')).toBeVisible({timeout: 20000});
    await expect(page.frameLocator('#source iframe').locator('#root')).toHaveAttribute('data-lib', 'Local');
});

test('侧栏操作与代码框对齐，切换全屏和预览后可在侧栏应用草稿', async ({page}) => {
    await mock(page, fixture());
    await openPanel(page);
    const detail = page.locator('.datavisool-config-detail');
    const toolbar = detail.locator('.uc-compact .top');
    await expect(toolbar.getByRole('button')).toHaveText(['全屏编辑', '运行预览', '应用到画布']);
    for (const [width, gap, height] of [[476, 8, 36], [344, 6, 34]]) {
        await detail.evaluate((el, width) => { el.style.width = width + 'px'; }, width);
        const layout = await detail.evaluate((el) => {
            const box = (selector: string) => el.querySelector(selector)!.getBoundingClientRect();
            const info = box('.component-info');
            const code = box('.uc-main');
            const buttons = [...el.querySelectorAll('.uc-compact .top button')];
            const [edit, run, apply] = buttons.map((button) => button.getBoundingClientRect());
            return {
                gaps: [edit.top - info.bottom, run.left - edit.right, apply.left - run.right, code.top - apply.bottom],
                aligned: edit.left === code.left && apply.right === code.right && edit.top === run.top && run.top === apply.top,
                heights: [edit.height, run.height, apply.height],
                fits: buttons.every((button) => button.scrollWidth <= button.clientWidth && button.querySelector('svg')!.clientWidth > 0),
            };
        });
        expect(layout).toEqual({gaps: [10, gap, gap, 10], aligned: true, heights: [height, height, height], fits: true});
    }
    await toolbar.getByRole('button', {name: '全屏编辑'}).click();
    await edit(page, 'HTML', '<button>草稿</button>');
    const back = page.getByRole('button', {name: '返回侧栏并保留草稿'});
    await back.click();
    await toolbar.getByRole('button', {name: '运行预览'}).click();
    await expect(page.frameLocator('.uc-wide iframe').getByRole('button')).toHaveText('草稿');
    const canvasButton = page.frameLocator('#source iframe').getByRole('button');
    await expect(canvasButton).toHaveText('启动');
    await back.click();
    await toolbar.getByRole('button', {name: '应用到画布'}).click();
    await expect(canvasButton).toHaveText('草稿');
});

test('组件库加入空白实例，代码与依赖按需加载', async ({page}) => {
    const read = await mock(page, {canvasManager});
    const requests = new Set<string>();
    page.on('request', (request) => requests.add(new URL(request.url()).pathname));
    await page.goto('/designer?id=code');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: 25000});
    await page.getByRole('button', {name: '组件库', exact: true}).click();
    await page.getByPlaceholder('搜索组件').fill('万能代码组件');
    const card = page.locator('.dl-component-list [data-type="UniversalCode"]');
    await expect(card).toBeVisible();
    expect([...requests].some((path) => path.includes('universal-code/View'))).toBe(false);
    await card.dblclick();
    const node = page.locator('#designer-ds-content [data-type="UniversalCode"]');
    await expect(node).toBeVisible();
    await expect(node.locator('iframe')).toHaveCount(0);
    await node.dblclick();
    const id = await node.evaluate((element) => element.id);
    expect(id).toBeTruthy();
    await expect(page.locator('.component-info-id em')).toHaveText(id);
    await page.locator('.datavisool-config-menu').getByRole('button', {name: '代码', exact: true}).click();
    await edit(page, 'HTML', '<strong>新建组件</strong>');
    await page.locator('.uc-editor').getByText('应用到画布').click();
    await expect(node.frameLocator('iframe').locator('strong')).toHaveText('新建组件');
    expect([...requests].some((path) => path.includes('/dist/echarts.min.js'))).toBe(false);
    await save(page);
    const config = read().layerManager.elemConfigs[id];
    expect(config.base.id).toBe(id);
    expect(config.code).toEqual({...empty, html: '<strong>新建组件</strong>'});
});

test('在线依赖延迟到达时保留最新数据，同名库按实例隔离，G2Plot 可用', async ({page}) => {
    const library = {source: 'url', name: 'Sample', url: 'https://script.example.test/v2.js', version: '2'};
    const js = 'ctx.onDataChange(rows => ctx.container.textContent = ctx.libs.Sample + ":" + rows.join(","))';
    await mock(
        page,
        fixture(
            {
                ...empty,
                dependencies: [{source: 'file', name: 'Sample', version: '1', script: 'window.Sample = "local"'}],
                javascript: js,
            },
            {
                ...empty,
                dependencies: [library, {source: 'builtin', name: 'G2Plot', version: '2.4.35'}],
                javascript: js + ';ctx.container.dataset.plot = typeof ctx.libs.G2Plot.Line',
            }
        )
    );
    await page.route(library.url, async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 250));
        await route.fulfill({
            contentType: 'application/javascript',
            headers: {'Access-Control-Allow-Origin': '*'},
            body: 'window.Sample = "online"',
        });
    });
    await page.goto('/preview?id=code');
    await expect(page.frameLocator('#source iframe').locator('#root')).toHaveText('local:3,5', {timeout: 25000});
    const result = page.frameLocator('#target iframe').locator('#root');
    await expect(result).toHaveText('online:8,10', {timeout: 15000});
    await expect(result).toHaveAttribute('data-plot', 'function');
    expect(await page.evaluate(() => 'Sample' in window)).toBe(false);
});

test('沿用公共数据面板，编辑时手动测试，预览按数据源取数，不传连接配置', async ({page}) => {
    const project = fixture(source, {
        ...empty,
        javascript: `
        ctx.onDataChange(value => {
            ctx.container.textContent = value;
            ctx.container.dataset.api = String('config' in ctx || 'headers' in ctx);
        });`,
    });
    Object.assign(project.layerManager.elemConfigs.target, {
        data: {
            sourceType: 'api',
            apiData: {url: '/sales-data', method: 'get', headers: {'X-Fixture': 'private'}},
            value: '已保存',
        },
    });
    await mock(page, project);
    let requests = 0;
    await page.route('**/sales-data', (route) => route.fulfill({json: '结果' + ++requests}));
    await page.goto('/designer?id=code');
    const result = page.frameLocator('#target iframe').locator('#root');
    await expect(result).toHaveText('已保存', {timeout: 25000});
    expect(requests).toBe(0);
    await page.locator('#target').dblclick();
    await page.locator('.datavisool-config-menu').getByRole('button', {name: '数据', exact: true}).click();
    await page.getByRole('button', {name: '测试', exact: true}).click();
    await expect(result).toHaveText('结果1');
    await expect(result).toHaveAttribute('data-api', 'false');
    await page.goto('/preview?id=code');
    await expect(result).toHaveText('结果2', {timeout: 25000});
    expect(requests).toBe(2);
});

test('动态脚本只读选择、同源静态脚本、取消预览清理与加载失败提示', async ({page}) => {
    await mock(page, fixture());
    const messages: string[] = [];
    page.on('console', (message) => messages.push(message.text()));
    await page.route('**/api/dynamicScript/list', (route) =>
        route.fulfill({
            json: {
                code: 200,
                msg: '',
                data: [{name: '本地资源', url: '/static/dynamic/test.js'}],
            },
        })
    );
    await page.route('**/static/dynamic/test.js', (route) =>
        route.fulfill({
            contentType: 'application/javascript',
            body: 'window.Shared = {message:"资源已加载"}',
        })
    );
    await page.route('https://script.example.test/missing.js', (route) => route.abort());
    await openPanel(page);
    const panel = page.locator('.uc-editor');
    await edit(
        page,
        'JS',
        `ctx.container.textContent = ctx.libs.Shared.message;
        ctx.onDestroy(() => console.log('uc-preview-destroyed'));`
    );
    await panel.getByText('依赖管理').click();
    const deps = page.locator('.uc-settings');
    await deps.getByLabel('选择动态脚本').selectOption({label: '本地资源'});
    await deps.getByLabel('全局变量名').fill('Shared');
    await deps.getByText('确定').click();
    await panel.getByRole('button', {name: '运行预览'}).click();
    await expect(panel.frameLocator('iframe').locator('#root')).toHaveText('资源已加载');
    expect(await page.evaluate(() => 'Shared' in window)).toBe(false);
    await panel.getByRole('button', {name: '停止预览'}).click();
    await expect.poll(() => messages.filter((message) => message === 'uc-preview-destroyed').length).toBe(1);
    await panel.getByText('依赖管理').click();
    await deps.getByText('添加在线库').click();
    await deps.getByLabel('脚本地址').fill('https://script.example.test/missing.js');
    await deps.getByLabel('全局变量名').last().fill('Missing');
    await deps.getByText('确定').click();
    await panel.getByRole('button', {name: '运行预览'}).click();
    await expect(panel.getByRole('alert')).toContainText('无法加载脚本 Missing');
    await expect(page.frameLocator('#source iframe').getByRole('button')).toHaveText('启动');
});

test('创建动作和事件，更新已有蓝图节点，重开后保留自定义接口', async ({page}, info) => {
    await mock(page, fixture());
    await openPanel(page);
    const panel = page.locator('.uc-editor');
    await page.setViewportSize({width: 1440, height: 1040});
    await panel.screenshot({path: info.outputPath('sidebar.png')});
    await panel.getByRole('button', {name: '添加输入动作'}).click();
    const popup = page.locator('.uc-overlay');
    await popup.getByLabel('动作名称').fill('复位');
    await expect(popup.locator('.snippet')).toContainText("ctx.on('复位'");
    await popup.getByText('添加动作', {exact: true}).click();
    await panel.getByRole('button', {name: '添加输出事件'}).click();
    await popup.getByLabel('事件名称').fill('点击设备');
    await popup.getByText('添加事件', {exact: true}).click();
    await expect(popup.getByRole('alert')).toContainText('重复');
    await popup.getByLabel('事件名称').fill('复位成功');
    await popup.getByText('添加事件', {exact: true}).click();
    await panel.getByText('应用到画布').click();
    await save(page);
    await page.reload();
    await expect(page.locator('#source iframe')).toHaveCount(1, {timeout: 20000});
    await page.getByRole('button', {name: '打开蓝图编辑器'}).click();
    const node = page.locator('.bp-node-container[data-nid="source"]');
    await expect(node.getByText('复位', {exact: true})).toBeVisible();
    await expect(node.getByText('复位成功', {exact: true})).toBeVisible();
    await expect(node.getByText('点击设备', {exact: true})).toBeVisible();
});

test('全屏销售趋势示例可定位、模拟输入、查看输出和保存，空白画布不受预览影响', async ({page}, info) => {
    await page.setViewportSize({width: 1536, height: 900});
    const read = await mock(page, {canvasManager});
    await page.goto('/designer?id=code');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: 25000});
    await page.getByRole('button', {name: '组件库', exact: true}).click();
    await page.getByPlaceholder('搜索组件').fill('万能代码组件');
    await page.locator('.dl-component-list [data-type="UniversalCode"]').dblclick();
    const node = page.locator('#designer-ds-content [data-type="UniversalCode"]');
    await node.dblclick();
    await page.locator('.datavisool-config-menu').getByRole('button', {name: '代码', exact: true}).click();
    const panel = page.locator('.uc-editor');
    await panel.getByText('全屏编辑').click();
    await panel.getByText('载入销售趋势示例').click();
    const view = panel.frameLocator('iframe');
    await expect(view.locator('#amount')).toHaveText('322,760', {timeout: 15000});
    await expect(panel.locator('.uc-live')).toHaveText('运行中');
    await expect(node.locator('iframe')).toHaveCount(0);
    await panel.getByRole('button', {name: 'HTML', exact: true}).click();
    await panel.getByText('切换周期', {exact: true}).click();
    await expect(panel.locator('.uc-status')).toContainText('行 11');
    await expect(panel.locator('.cm-target:visible')).toHaveCount(1);
    await panel.getByRole('button', {name: '模拟触发「切换周期」'}).click();
    await page.mouse.move(2, 2);
    await panel.locator('.uc-sim').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    await page.screenshot({path: info.outputPath('simulator.png')});
    await panel.getByLabel('传入参数').fill('bad');
    await panel.getByText('触发动作', {exact: true}).click();
    await expect(panel.getByRole('alert')).toContainText('有效的 JSON');
    await panel.getByLabel('传入参数').fill('{"days":30}');
    await panel.getByText('触发动作', {exact: true}).click();
    await expect(panel.getByRole('log')).toContainText('周期已切换');
    await page.mouse.move(2, 2);
    await page.screenshot({path: info.outputPath('workbench.png')});
    await panel.getByRole('button', {name: '添加输入动作'}).click();
    await page.getByLabel('动作名称').fill('更新标题');
    await page.locator('.uc-overlay .float').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    await page.screenshot({path: info.outputPath('create.png')});
    await page.keyboard.press('Escape');
    await panel.getByRole('button', {name: '模拟触发「切换周期」'}).click();
    await panel.getByLabel('传入参数').fill('{"days":7}');
    await panel.getByText('触发动作', {exact: true}).click();
    await expect(view.locator('#amount')).toHaveText('104,250');
    await expect(panel.getByRole('log')).toContainText('{"days":7}');
    await panel.getByText('当前数据', {exact: true}).click();
    await expect(panel.locator('tbody tr')).toHaveCount(30);
    await panel.getByText('控制台', {exact: true}).click();
    const separator = panel.getByRole('separator', {name: '调节预览宽度'});
    const handle = (await separator.boundingBox())!;
    const startWidth = (await panel.locator('.uc-result').boundingBox())!.width;
    await page.mouse.move(handle.x + 0.5, handle.y + 50);
    await page.mouse.down();
    await page.mouse.move(handle.x - 65, handle.y + 50, {steps: 5});
    await page.mouse.up();
    expect((await panel.locator('.uc-result').boundingBox())!.width).toBeGreaterThan(startWidth + 50);
    await panel.getByRole('button', {name: '收起侧栏'}).click();
    await expect(panel.getByRole('button', {name: '展开侧栏'})).toBeVisible();
    await panel.getByRole('button', {name: '专注编辑'}).click();
    await expect(panel.locator('.uc-result')).toBeHidden();
    await panel.getByRole('button', {name: '恢复布局'}).click();
    await expect(view.locator('#amount')).toHaveText('104,250');
    await page.setViewportSize({width: 1024, height: 768});
    await expect(panel.locator('.uc-ctabs')).toBeInViewport();
    await page.setViewportSize({width: 1536, height: 900});
    await panel.getByText('应用到画布').click();
    await expect(node.frameLocator('iframe').locator('#amount')).toHaveText('322,760');
    await page.locator('.datavisool-config-menu').getByRole('button', {name: '基础', exact: true}).click();
    const id = await node.evaluate((element) => element.id);
    expect(id).toBeTruthy();
    await expect(page.locator('.component-info-id em')).toHaveText(id);
    await page.screenshot({path: info.outputPath('component-id.png')});
    await save(page);
    const [saved] = Object.values(read().layerManager.elemConfigs) as {data: {value: unknown[]}}[];
    expect(saved.data.value).toHaveLength(30);
    await page.goto('/preview?id=code');
    await expect(page.frameLocator('iframe[title="万能代码组件"]').locator('#amount')).toHaveText('322,760', {
        timeout: 15000,
    });
});

test('在独立预览模拟蓝图，可查找和保留草稿，改名只同步直接调用', async ({page}) => {
    const code = {
        ...source,
        actions: [action],
        javascript: [
            "// ctx.on('启动设备', noop)",
            'const text = "ctx.on(\'启动设备\', other)";',
            "ctx.on( '启动设备', value => {",
            '  ctx.container.textContent = String(value.id);',
            "  console.log('已处理', value.id);",
            "  ctx.emit('点击设备',value.id);",
            '})',
        ].join('\n'),
    };
    const read = await mock(page, fixture(code, target));
    await openPanel(page);
    const panel = page.locator('.uc-editor');
    await panel.getByText('全屏编辑').click();
    await panel.getByRole('button', {name: '查找代码'}).click();
    await panel.getByPlaceholder('查找内容').fill('ctx.container');
    await panel.getByPlaceholder('查找内容').press('Enter');
    await expect(panel.locator('.uc-status')).toContainText('行 4');
    await page.keyboard.press('Escape');
    await panel.getByRole('button', {name: '模拟触发「启动设备」'}).click();
    await panel.getByLabel('传入参数').fill('{"id":42}');
    await panel.getByText('触发动作', {exact: true}).click();
    await expect(panel.getByRole('log')).toContainText('已处理 42');
    await expect(panel.getByRole('log')).toContainText('点击设备');
    await expect(panel.frameLocator('iframe').locator('#root')).toHaveText('42');
    await expect(page.frameLocator('#target iframe').locator('#root')).not.toHaveAttribute('data-received', '42');
    await panel.getByRole('button', {name: '管理「启动设备」'}).click();
    await page.getByText('重命名', {exact: true}).click();
    await page.getByLabel('动作名称').fill('激活');
    await page.getByRole('button', {name: '确认修改'}).click();
    await panel.getByRole('button', {name: '返回侧栏并保留草稿'}).click();
    await expect(panel.getByText('激活', {exact: true})).toBeVisible();
    await panel.getByText('应用到画布').click();
    await save(page);
    const js = read().layerManager.elemConfigs.source.code.javascript;
    expect(js).toContain("ctx.on( '激活', value");
    expect(js).toContain("// ctx.on('启动设备', noop)");
    expect(js).toContain("ctx.on('启动设备', other)");
});

test('在代码工作区打开通用数据表单，测试 API 结果同步到预览，保留未应用代码', async ({page}) => {
    const project = fixture();
    Object.assign(project.layerManager.elemConfigs.source, {
        data: {
            sourceType: 'api',
            apiData: {url: '/monthly-result', method: 'get'},
            value: '原数据',
        },
    });
    await mock(page, project);
    await page.route('**/monthly-result', (route) => route.fulfill({json: '已更新'}));
    await openPanel(page);
    const panel = page.locator('.uc-editor');
    await edit(page, 'JS', 'ctx.onDataChange(value => ctx.container.textContent = "结果 " + value)');
    await panel.getByText('全屏编辑').click();
    const result = panel.frameLocator('iframe').locator('#root');
    await expect(result).toHaveText('结果 原数据');
    await panel.getByRole('button', {name: '配置数据源'}).click();
    const form = page.locator('.datavisool-dialog').filter({hasText: '数据源'});
    await form.getByRole('button', {name: '测试', exact: true}).click();
    await expect(page.frameLocator('#source iframe').getByRole('button')).toHaveText('启动');
    await expect(form).toContainText('已更新');
    await form.getByRole('button', {name: '关闭', exact: true}).click();
    await expect(result).toHaveText('结果 已更新');
    await expect(panel.locator('.dirty')).toHaveText('未应用');
});
