/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import type {DataConfigType} from '@datavisool/sdk/types';
import {renderedLayer} from '../editor-dock/support';

const readingId = 'live-reading';
const releaseSurface = '.datavisool-project-release';

export function readingProject(data: DataConfigType) {
    return {
        canvasManager: {width: 960, height: 540, adaptationType: 'none'},
        layerManager: {
            layerHeader: readingId,
            layerTail: readingId,
            layerConfigs: {
                [readingId]: {id: readingId, type: 'BaseText', name: '实时读数', x: 20, y: 20, width: 680, height: 60, order: 1},
            },
            elemConfigs: {[readingId]: {base: {id: readingId, type: 'BaseText', name: '实时读数'}, data}},
        },
    };
}

export async function editSavedProject(page: Page, headers: Record<string, string>, project: unknown, fixtureBackend?: string) {
    const endpoint = '/api/project/create';
    const response = await page.request.post(fixtureBackend ? new URL(endpoint, fixtureBackend).href : endpoint, {headers, data: {
        name: `真实数据连接 ${randomUUID()}`, dataJson: JSON.stringify(project),
    }});
    const result = await response.json();
    expect(result).toMatchObject({code: 200, data: expect.stringMatching(/^\d+$/)});
    await page.goto(`/designer?id=${result.data}`);
    await expect(page.locator('#designer-ds-content')).toBeVisible();
    return result.data as string;
}

export function reading(page: Page, surface = releaseSurface) {
    return renderedLayer(page, surface, readingId);
}
