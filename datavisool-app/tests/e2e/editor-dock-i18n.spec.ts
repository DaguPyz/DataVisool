/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {test,expect} from '@playwright/test';
import {setup,login,editor} from './editor-dock/support';
setup();
const entries = [
    ['资源库', 'Resource library', 'source-library'],
    ['图层', 'Layer', 'layer-list'],
    ['模板库', 'Template Library', 'template-lib'],
    ['全局变量', 'Global variable', 'global-variable'],
    ['子项目', 'Sub-project', 'sub-project'],
    ['Agent 工作台', 'Agent workbench', 'agent-workbench'],
] as const;
for (const [name, button, selector] of entries) test(`${name}英文界面不应残留中文`, async ({page}) => {
    const auth = await login(page);
    await page.evaluate(() => localStorage.setItem('datavisool-i18n-locale', 'en-US'));
    await editor(page, auth);
    await page.locator('.designer-left-menus').getByRole('button', {name: button, exact: true}).click();
    const panel = page.locator(`.${selector}`).first();
    await expect(panel).toBeVisible();
    if (selector === 'template-lib') {
        const input = panel.locator('input');
        await input.fill('no-matching-template-928341');
        await input.press('Enter');
        await expect(panel.locator('.template-empty')).toBeVisible();
    }
    const text = await panel.evaluate(el => {
        const copy = el.cloneNode(true) as HTMLElement;
        copy.querySelectorAll('.image-source-item,.video-source-item,.template-item').forEach(n => n.remove());
        return copy.innerText;
    });
    expect(text).not.toMatch(/[\u3400-\u9fff]/);
});
