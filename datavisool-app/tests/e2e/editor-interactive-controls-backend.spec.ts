/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {login, publishProject, releaseUrl, setup} from './editor-dock/support';

setup();
test.use({actionTimeout: 12_000});

const defaults = JSON.parse(readFileSync(new URL('./fixtures/builtin-legacy-defaults.json', import.meta.url), 'utf8'));
const fields = [
    {id: 'text-input', type: 'BaseInput', event: 'valueChange'},
    {id: 'option-input', type: 'BaseSelect', event: 'selectedChange', data: {sourceType: 'static', value: [
        {label: '不可用选项', value: -1, disabled: true}, {label: '有效的零值', value: 0},
    ]}},
    {id: 'active-switch', type: 'Switch', event: 'toggle'},
    {id: 'disabled-switch', type: 'Switch', event: 'toggle', style: {
        ...defaults.Switch.style, props: {...defaults.Switch.style.props, disabled: true},
    }},
    {id: 'multiple-tabs', type: 'BaseTab', event: 'valueChange', style: {...defaults.BaseTab.style, mode: 'multiple'}, data: {
        sourceType: 'static', value: [{label: '甲', value: 0}, {label: '乙', value: 1}, {label: '不允许选中', value: 2, disabled: true}],
    }},
    {id: 'leap-date', type: 'DateTimePicker', event: 'valueChange', data: {sourceType: 'static', value: '2024-02-28'}},
];

function buildProject() {
    const ids = fields.map(({id}) => id);
    return {
        canvasManager: {width: 760, height: 540, adaptationType: 'none'},
        layerManager: {
            layerHeader: ids[0], layerTail: ids.at(-1),
            layerConfigs: Object.fromEntries(fields.map(({type, id}, index) => [id, {
                id, type, name: id, prev: ids[index - 1], next: ids[index + 1],
                x: 40, y: 20 + index * 80, width: 480, height: 45, order: fields.length - index,
            }])),
            elemConfigs: Object.fromEntries(fields.map(({type, id, ...fixture}) => [id, {
                ...defaults[type], base: {id, type, name: id},
                ...(fixture.style ? {style: fixture.style} : {}), ...(fixture.data ? {data: fixture.data} : {}),
            }])),
        },
        bluePrintManager: [{
            pageId: 'control-events', pageName: '控件事件',
            bpNodeLayoutMap: Object.fromEntries(fields.map(({id}, index) => [`handle-${id}`, {
                id: `handle-${id}`, type: 'BPLogicalProcessNode', position: {x: 0, y: index * 120},
            }])),
            bpNodeConfigMap: Object.fromEntries(fields.map(({id}) => [`handle-${id}`, {
                id: `handle-${id}`, type: 'BPLogicalProcessNode', name: id,
                handler: `payload => { (globalThis.controlEvents ??= []).push([${JSON.stringify(id)}, ${id === 'multiple-tabs' ? 'payload.value' : 'payload'}]); }`,
            }])),
            bpAPMap: Object.fromEntries(fields.map(({id, event}) => [`${id}:${event}:1`, [`handle-${id}:execute:0`]])),
            bpAPLineMap: {}, bpLines: {},
        }],
    };
}

async function exerciseControls(page: Page) {
    const events = () => page.evaluate(() => Reflect.get(window, 'controlEvents') ?? []);

    const input = page.locator('#text-input input');
    await input.fill('零值 0 & 中文');
    await input.fill('');
    await expect(input).toHaveValue('');

    const select = page.locator('#option-input').getByRole('combobox');
    await select.press('ArrowDown');
    await expect(page.getByRole('option', {name: '不可用选项'})).toHaveAttribute('aria-disabled', 'true');
    await select.press('Home');
    await select.press('Enter');
    await expect(select).toHaveText('有效的零值');

    const toggle = page.locator('#active-switch').getByRole('switch');
    await expect(toggle).not.toBeChecked();
    await toggle.press('Space');
    await expect(toggle).toBeChecked();
    await toggle.press('Space');
    await expect(toggle).not.toBeChecked();
    await expect(page.locator('#disabled-switch').getByRole('switch')).toBeDisabled();

    const tabs = page.locator('#multiple-tabs');
    await tabs.getByText('不允许选中', {exact: true}).click();
    await expect(tabs.locator('.tab-item.active')).toHaveCount(0);
    for (const name of ['甲', '乙', '甲']) await tabs.getByText(name, {exact: true}).click();
    await expect(tabs.locator('.tab-item.active')).toHaveText('乙');

    const date = page.locator('#leap-date input[type="date"]');
    await expect(date).toHaveValue('2024-02-28');
    await date.fill('2024-02-29');
    await expect(date).toHaveValue('2024-02-29');
    await page.locator('#leap-date .date-time-picker-clear').click();
    await expect(date).toHaveValue('');

    await expect.poll(events).toEqual([
        ['text-input', '零值 0 & 中文'], ['text-input', ''], ['option-input', 0],
        ['active-switch', true], ['active-switch', false],
        ['multiple-tabs', [0]], ['multiple-tabs', [0, 1]], ['multiple-tabs', [1]],
        ['leap-date', '2024-02-29'], ['leap-date', ''],
    ]);
}

for (const mode of ['预览', '发布'] as const) {
    test(`${mode}中的表单控件保留零值、闰日和禁用状态，并把实际值送入蓝图`, async ({page, browser, baseURL}) => {
        const headers = await login(page);
        const response = await page.request.post('/api/project/create', {headers, data: {
            name: `交互控件-${randomUUID()}`, dataJson: JSON.stringify(buildProject()),
        }});
        const body = await response.json();
        expect(body).toMatchObject({code: 200, data: expect.stringMatching(/^\d+$/)});

        if (mode === '预览') {
            await page.goto(`/preview?id=${body.data}`);
            await exerciseControls(page);
            return;
        }

        await page.goto(`/designer?id=${body.data}`);
        await expect(page.locator('#designer-ds-content')).toBeVisible();
        const id = await publishProject(page);
        const anonymous = await browser.newContext({baseURL});
        try {
            const visitor = await anonymous.newPage();
            await visitor.goto(releaseUrl(id));
            await exerciseControls(visitor);
        } finally {
            await anonymous.close();
        }
    });
}
