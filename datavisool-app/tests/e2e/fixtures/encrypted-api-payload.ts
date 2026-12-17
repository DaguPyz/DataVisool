/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Page} from '@playwright/test';
import {constants, createCipheriv, createPublicKey, publicEncrypt, randomBytes} from 'node:crypto';

export async function encryptApiPayload(page: Page, payload: object | string) {
    const response = await page.request.get('/api/security/getEncryptKey');
    const body: {code: number; data?: {key: string}} = await response.json();
    if (!response.ok() || body.code !== 200 || !body.data?.key) throw new Error('测试数据加密公钥加载失败');

    const key = createPublicKey({key: Buffer.from(body.data.key, 'base64'), format: 'der', type: 'spki'});
    const aesKey = randomBytes(32);
    const iv = randomBytes(16);
    const cipher = createCipheriv('aes-256-cbc', aesKey, iv);
    const encryptedData = Buffer.concat([cipher.update(typeof payload === 'string' ? payload : JSON.stringify(payload), 'utf8'), cipher.final()]);
    const encryptedAesKey = publicEncrypt({key, padding: constants.RSA_PKCS1_PADDING}, Buffer.from(aesKey.toString('base64')));
    return {encryptedData: encryptedData.toString('base64'), encryptedAesKey: encryptedAesKey.toString('base64'), iv: iv.toString('base64')};
}
