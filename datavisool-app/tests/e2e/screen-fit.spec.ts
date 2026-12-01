/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test} from '@playwright/test';

declare global {
    interface Window {
        screenFitFixture: {
            state: {scale: number[]; changes: number; ready: boolean};
            mount(): void;
            stopProvider(): Promise<string>;
            stop(): Promise<boolean>;
        };
    }
}

test.use({viewport: {width: 800, height: 600}});
test.beforeEach(async ({page}) => {
    await page.route(url => url.pathname === '/src/index.tsx', async route => {
        const response = await route.fetch({url: new URL('/tests/e2e/fixtures/screen-fit-host.tsx', route.request().url()).href});
        await route.fulfill({response});
    });
});

for (const [mode, expected, overflow] of [
    ['scale', [0.75, 0.75], ['hidden', 'hidden']],
    ['full-screen', [0.8, 0.75], ['hidden', 'hidden']],
    ['full-x', [0.8, 0.8], ['hidden', 'scroll']],
    ['full-y', [0.75, 0.75], ['scroll', 'hidden']],
] as const) {
    test(`${mode} 保持画布尺寸、缩放比例和滚动方向`, async ({page}) => {
        await page.goto('/?mode=' + mode);
        await page.waitForFunction(() => window.screenFitFixture?.state.ready);
        await page.evaluate(() => window.screenFitFixture.mount());
        await expect(page.getByTestId('canvas')).toBeVisible();
        await expect.poll(() => page.evaluate(() => window.screenFitFixture.state.scale)).toEqual([...expected]);
        await expect(page.locator('.screen-wrapper')).toHaveCSS('width', '1000px');
        await expect(page.locator('.screen-wrapper')).toHaveCSS('height', '800px');
        await expect(page.locator('.react-screen-box')).toHaveCSS('overflow-x', overflow[0]);
        await expect(page.locator('.react-screen-box')).toHaveCSS('overflow-y', overflow[1]);
        await page.evaluate(() => window.screenFitFixture.stop());
    });
}

test('按需加载、响应窗口变化，并在停止时卸载组件和恢复页面滚动', async ({page}) => {
    const loadedModules: string[] = [];
    const errors: string[] = [];
    page.on('request', request => { loadedModules.push(new URL(request.url()).pathname); });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/?mode=scale');
    await page.waitForFunction(() => window.screenFitFixture?.state.ready);
    expect(loadedModules.some(path => path.endsWith('/screen-fit/ScreenFit.tsx'))).toBe(false);
    await page.evaluate(() => window.screenFitFixture.mount());
    await expect(page.getByTestId('canvas')).toBeVisible();
    expect(loadedModules.some(path => path.endsWith('/screen-fit/ScreenFit.tsx'))).toBe(true);
    await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');
    expect(await page.evaluate(() => window.screenFitFixture.stopProvider())).toContain('required by');
    await page.setViewportSize({width: 1200, height: 900});
    await expect.poll(() => page.evaluate(() => window.screenFitFixture.state.scale)).toEqual([1.125, 1.125]);
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    expect(await page.evaluate(() => window.screenFitFixture.stop())).toBe(true);
    await expect(page.getByTestId('canvas')).toHaveCount(0);
    await expect(page.locator('body')).toHaveCSS('overflow', 'auto');
    const changes = await page.evaluate(() => window.screenFitFixture.state.changes);
    await page.setViewportSize({width: 640, height: 480});
    await page.waitForTimeout(350);
    expect(await page.evaluate(() => window.screenFitFixture.state.changes)).toBe(changes);
    expect(errors).toEqual([]);
});
