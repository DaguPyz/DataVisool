/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type APIResponse, type Page, type Response} from '@playwright/test';
import type {DataConfigType} from '@datavisool/sdk/types';
import ProjectDataCodecUtil from '../../../src/util/ProjectDataCodecUtil.ts';

export const importEndpoint = '/api/import/importProject';

export const projectAction = async (page: Page, name: string) => {
    await page.getByRole('button', {name: '更多项目操作'}).click();
    await page.getByRole('menuitem', {name, exact: true}).click();
};

export async function openProjectFileChooser(page: Page) {
    if (page.context().browser()?.browserType().name() === 'firefox') {
        // Firefox closes the intercepted native picker with a cancel event before Playwright supplies the file.
        await page.evaluate(() => {
            const inputPrototype = HTMLInputElement.prototype;
            const click = inputPrototype.click;
            inputPrototype.click = function (this: HTMLInputElement) {
                if (this.type === 'file' && this.accept === '.zip') {
                    inputPrototype.click = click;
                    this.addEventListener('cancel', event => event.stopImmediatePropagation(), {capture: true, once: true});
                }
                click.call(this);
            };
        });
    }
    const [chooser] = await Promise.all([
        page.waitForEvent('filechooser', {timeout: 10_000}),
        projectAction(page, '导入项目'),
    ]);
    return chooser;
}

export async function selectImportFile(page: Page, archivePath: string) {
    await (await openProjectFileChooser(page)).setFiles(archivePath);
    const dialog = page.getByRole('dialog', {name: '导入项目'});
    await expect(dialog).toBeVisible();
    return dialog;
}

export async function submitImport(page: Page, archivePath: string, passphrase: string) {
    const dialog = await selectImportFile(page, archivePath);
    await dialog.getByPlaceholder(/若项目包已加密/).fill(passphrase);
    const [response] = await Promise.all([
        page.waitForResponse(response => new URL(response.url()).pathname === importEndpoint, {timeout: 15_000}),
        dialog.getByRole('button', {name: '开始导入'}).click(),
    ]);
    return response;
}

export async function responseData<T>(response: APIResponse | Response) {
    const result = await response.json();
    expect(result).toMatchObject({code: 200});
    return result.data as T;
}

export async function projectJson(page: Page, id: string, headers: Record<string, string>) {
    const result = await responseData<{dataJson: string}>(await page.request.get(`/api/project/getProjectData/${id}`, {headers}));
    return ProjectDataCodecUtil.decompressIfNeeded(result.dataJson);
}

export async function startPlainExport(page: Page) {
    await projectAction(page, '导出项目');
    const dialog = page.getByRole('dialog', {name: '导出选项'});
    const encrypt = dialog.getByRole('checkbox', {name: '整包加密'});
    await encrypt.press('Space');
    await expect(encrypt).not.toBeChecked();
    const pending = page.waitForEvent('download', {timeout: 15_000});
    await dialog.getByRole('button', {name: '下一步'}).click();
    return pending;
}

type TransferLayer = {
    id: string;
    type: string;
    name: string;
    style?: Record<string, unknown>;
    data?: DataConfigType<string>;
};

export function transferText(id: string, value: string): TransferLayer {
    return {id, type: 'BaseText', name: value, data: {sourceType: 'static', value, staticData: {value}}};
}

export function transferCanvas(layers: TransferLayer[]) {
    return {
        canvasManager: {width: 960, height: Math.max(540, layers.length * 160), adaptationType: 'none'},
        layerManager: {
            layerHeader: layers[0].id,
            layerTail: layers[layers.length - 1].id,
            layerConfigs: Object.fromEntries(layers.map(({id, type, name}, index) => [id, {
                id, type, name, x: 20, y: 20 + index * 160, width: 440, height: 130, order: layers.length - index,
                prev: layers[index - 1]?.id, next: layers[index + 1]?.id,
            }])),
            elemConfigs: Object.fromEntries(layers.map(({id, type, name, style, data}) => [id, {
                base: {id, type, name}, style, data,
            }])),
        },
    };
}

export async function storeCanvas(page: Page, project: {id: string; headers: Record<string, string>}, layers: TransferLayer[]) {
    expect(await responseData<boolean>(await page.request.post('/api/project/update', {
        headers: project.headers, data: {id: project.id, dataJson: JSON.stringify(transferCanvas(layers))},
    }))).toBe(true);
    await page.reload();
    await expect(page.locator('#designer-ds-content')).toBeVisible();
}

export function transferTarget() {
    const targetUrl = process.env.DATAVISOOL_E2E_TRANSFER_TARGET_URL ?? '';
    const targetDatabase = process.env.DATAVISOOL_TEST_TRANSFER_MYSQL_DATABASE ?? '';
    const username = process.env.DATAVISOOL_E2E_TRANSFER_USERNAME ?? '';
    const password = process.env.DATAVISOOL_E2E_TRANSFER_PASSWORD ?? '';
    const loopbackPort = /^http:\/\/(?:127\.0\.0\.1|localhost):([1-9]\d{0,4})$/;
    const targetPort = loopbackPort.exec(targetUrl)?.[1];
    const sourcePort = loopbackPort.exec(process.env.DATAVISOOL_SERVER_DEV_TARGET ?? '')?.[1];
    test.skip(!targetPort || targetPort === sourcePort || !username || !password
        || !/^datavisool_dock_test_transfer_[a-z0-9_]+$/.test(targetDatabase)
        || targetDatabase === process.env.DATAVISOOL_TEST_MYSQL_DATABASE,
    '需要不同端口、不同 MySQL 库及独立资源目录的本机隔离目标实例');
    return {url: targetUrl, account: {username, password}};
}
