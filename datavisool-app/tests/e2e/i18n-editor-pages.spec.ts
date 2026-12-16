/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Locator} from '@playwright/test';
import {switchLocale, untranslatedAttributes} from './fixtures/i18n';

const layerId = 'i18n-fixture-text';
const project = {
    canvasManager: {width: 840, height: 480, adaptationType: 'none'},
    layerManager: {
        layerHeader: layerId,
        layerTail: layerId,
        layerConfigs: {[layerId]: {id: layerId, type: 'BaseText', name: 'Fixture layer', x: 15, y: 15, width: 226, height: 58, order: 1}},
        elemConfigs: {[layerId]: {
            base: {id: layerId, type: 'BaseText', name: 'Fixture layer'},
            style: {fontSize: 16, lineHeight: 1, color: '#ffffff', fontFamily: 'sans-serif'},
            data: {sourceType: 'static', value: 'Fixture text'},
        }},
    },
    bluePrintManager: [{pageId: 'fixture-blueprint', pageName: 'Fixture blueprint', bpNodeLayoutMap: {}, bpNodeConfigMap: {}, bpLines: {}, bpAPMap: {}, bpAPLineMap: {}}],
};

const hasChinese = /[\p{Script=Han}]/u;

async function expectEnglishUi(region: Locator) {
    await expect(region).toBeVisible();
    await expect(region).not.toContainText(hasChinese, {useInnerText: true});
    await expect.poll(() => untranslatedAttributes(region)).toEqual([]);
}

test.beforeEach(async ({page}) => {
    await page.setViewportSize({width: 1440, height: 900});
    await page.addInitScript(() => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
            id: 'fixture-user', username: 'tester', name: 'Test User', token: 'fixture-token', roles: ['ROLE_USER'],
        }));
    });
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => {
        const {pathname} = new URL(route.request().url());
        const data = /^\/api\/project\/(?:getProjectData|getProjectInfo)\//.test(pathname)
            ? {id: 'i18n-fixture', name: 'Fixture project', pid: null, dataJson: JSON.stringify(project)}
            : /(?:page|pageList)$/.test(pathname) ? {records: [], total: 0, size: 10, current: 1} : [];
        return route.fulfill({json: {code: 200, msg: '', data}});
    });
    await page.goto('/designer?id=i18n-fixture');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: 10_000});
    await expect(page.locator('.base-text-component')).toHaveText('Fixture text');
});

test('编辑器工具栏、画布控件和菜单在原场景切换', async ({page}) => {
    await expect(page.getByRole('button', {name: '选择工具', exact: true})).toBeVisible();
    await switchLocale(page, 'en-US');
    await expect(page.getByRole('button', {name: 'Select tool', exact: true})).toBeVisible();
    await expect(page.getByRole('group', {name: 'Canvas zoom'})).toBeVisible();
    await expectEnglishUi(page.locator('.workspace-toolbar-container'));
    await expect(page.locator('.base-text-component')).toHaveText('Fixture text');
    await switchLocale(page, 'zh-CN');
    await expect(page.getByRole('button', {name: '选择工具', exact: true})).toBeVisible();
});

const dock = [
    ['组件库', '组件库'], ['资源库', '资源库'], ['图层', '图层列表'],
    ['模板库', '模板库'], ['全局变量', '全局变量'], ['子项目', '子项目'],
] as const;

for (const [button, heading] of dock) {
    test(`${button} 打开后即时更新文案和控件标签`, async ({page}) => {
        await page.locator('.designer-left-menus').getByRole('button', {name: button, exact: true}).click();
        const region = page.locator('.designer-left-panel');
        await expect(region.getByRole('heading', {name: heading, exact: true})).toBeVisible();
        await switchLocale(page, 'en-US');
        await expectEnglishUi(region);
        await switchLocale(page, 'zh-CN');
        await expect(region.getByRole('heading', {name: heading, exact: true})).toBeVisible();
    });
}

const dialogs = [
    ['快捷键帮助', '.hotkey-modal'],
    ['画布设置', '.datavisool-header-canvas-config-dialog'],
    ['主题设置', '.datavisool-theme-config-global-dialog'],
    ['全局滤镜', '.datavisool-global-filter-dialog'],
    ['发布项目', '.datavisool-header-release-config-dialog'],
] as const;

for (const [button, selector] of dialogs) {
    test(`${button} 保持打开并即时切换语言`, async ({page}) => {
        await page.getByRole('button', {name: button, exact: true}).click();
        const dialog = page.locator(selector);
        await expect(dialog).toBeVisible();
        await expect(dialog).toContainText(hasChinese, {useInnerText: true});
        await switchLocale(page, 'en-US');
        await expectEnglishUi(dialog);
        await switchLocale(page, 'zh-CN');
        await expect(dialog).toContainText(hasChinese, {useInnerText: true});
    });
}

test('蓝图工作区在打开后即时切换语言', async ({page}) => {
    await page.getByRole('button', {name: '打开蓝图编辑器', exact: true}).click();
    const workspace = page.locator('.bp-workspace-shell');
    const title = workspace.locator('.bp-header-title');
    await expect(title).toHaveText('蓝图编辑器');
    await switchLocale(page, 'en-US');
    await expect(title).toHaveText('Blueprint Editor');
    await expectEnglishUi(workspace);
    await switchLocale(page, 'zh-CN');
    await expect(title).toHaveText('蓝图编辑器');
});

test('属性区保持同一配置页切换，仍显示原项目数据', async ({page}) => {
    await page.locator('.designer-left-menus').getByRole('button', {name: '图层', exact: true}).click();
    await page.locator(`.layer-list .layer-item[data-id="${layerId}"]`).click();
    const inspector = page.locator('.designer-right');
    await inspector.getByRole('button', {name: '基础', exact: true}).click();
    const name = inspector.getByRole('textbox').filter({visible: true}).first();
    await expect(name).toHaveValue('Fixture layer');
    await switchLocale(page, 'en-US');
    await expectEnglishUi(inspector);
    await expect(name).toHaveValue('Fixture layer');
    await switchLocale(page, 'zh-CN');
    await expect(inspector.getByRole('button', {name: '基础', exact: true})).toBeVisible();
});

test('AI 面板保持打开并更新文案', async ({page}) => {
    await page.getByRole('button', {name: 'Agent 工作台', exact: true}).click();
    const panel = page.locator('.agent-workbench');
    await expect(panel).toBeVisible();
    await expect(panel).toContainText(hasChinese, {useInnerText: true});
    await switchLocale(page, 'en-US');
    await expectEnglishUi(panel);
    await switchLocale(page, 'zh-CN');
    await expect(panel).toContainText(hasChinese, {useInnerText: true});
});

test('导入窗口切换语言时保留已填写的口令', async ({page}) => {
    await page.getByRole('button', {name: '更多项目操作'}).click();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('menuitem', {name: '导入项目'}).click();
    await (await chooser).setFiles({name: 'fixture.zip', mimeType: 'application/zip', buffer: Buffer.from([])});
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', {name: '导入项目'})).toBeVisible();
    await dialog.getByPlaceholder(/若项目包已加密/).fill('fixture-password');

    await switchLocale(page, 'en-US');
    await expect(dialog.getByRole('heading', {name: 'Import project'})).toBeVisible();
    await expect(dialog.getByPlaceholder(/If the project package is encrypted/)).toHaveValue('fixture-password');
    await expect(dialog.getByRole('button', {name: 'Start import'})).toBeVisible();
    await expectEnglishUi(dialog);
    await dialog.getByRole('button', {name: 'Cancel', exact: true}).click();
    await expect(dialog).toHaveCount(0);
});

test('导出窗口和加密选项原地切换语言', async ({page}) => {
    await page.getByRole('button', {name: '更多项目操作'}).click();
    await page.getByRole('menuitem', {name: '导出项目'}).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', {name: '导出选项'})).toBeVisible();
    await dialog.getByPlaceholder('请输入导出口令').fill('fixture-password');
    await switchLocale(page, 'en-US');
    await expect(dialog.getByRole('heading', {name: 'Export options'})).toBeVisible();
    await expect(dialog.locator('input[type="password"]').first()).toHaveValue('fixture-password');
    await expectEnglishUi(dialog);
    await dialog.getByRole('button', {name: 'Cancel', exact: true}).click();
    await expect(dialog).toHaveCount(0);
});

test('已打开的项目导入结果更新提示文字并保留原始资源路径', async ({page}) => {
    const asset = '项目 42：BaseImage（销售图表）.style.localUrl';
    await page.route('**/api/import/importProject', route => route.fulfill({
        json: {code: 200, data: true, msg: '项目已导入，但有 1 处本地资源未能关联到项目包，原地址已保留，请检查：' + asset + '。'},
    }));
    await page.getByRole('button', {name: '更多项目操作'}).click();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('menuitem', {name: '导入项目'}).click();
    await (await chooser).setFiles({name: 'fixture.zip', mimeType: 'application/zip', buffer: Buffer.from([])});
    await page.getByRole('button', {name: '开始导入'}).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', {name: '项目导入完成'})).toBeVisible();
    await expect(dialog).toContainText('原地址已保留');

    await switchLocale(page, 'en-US');
    await expect(dialog).toContainText('1 local asset could not be linked to the package.');
    await expect(dialog).toContainText(asset);
    await expect(dialog.getByRole('button', {name: 'Reload', exact: true})).toBeVisible();
});
