/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IdGenerate} from '@datavisool/sdk';
import type {IBluePrintManager} from '@datavisool/sdk/types';
import type {DesignerBlueprintPage} from '@datavisool/sdk/plugin/contracts/designerBlueprint';

const MAX_BLUEPRINT_PAGE_COUNT = 2048;

const sanitizeBluePrintPages = (data?: Array<IBluePrintManager | null | undefined>) => {
    if (!Array.isArray(data) || data.length === 0) return [];
    const sanitized: IBluePrintManager[] = [];
    const seenPageIds = new Set<string>();
    let duplicateCount = 0;
    let invalidCount = 0;
    let truncatedCount = 0;

    for (const item of data) {
        if (!item || typeof item !== 'object') {
            invalidCount++;
            continue;
        }
        const pageId = typeof item.pageId === 'string' ? item.pageId.trim() : '';
        if (pageId) {
            if (seenPageIds.has(pageId)) {
                duplicateCount++;
                continue;
            }
            seenPageIds.add(pageId);
        }
        if (sanitized.length >= MAX_BLUEPRINT_PAGE_COUNT) {
            truncatedCount++;
            continue;
        }
        sanitized.push(item);
    }

    if (duplicateCount > 0 || invalidCount > 0 || truncatedCount > 0) {
        console.warn(`[BluePrintManager] sanitized blueprint pages: kept=${sanitized.length}, duplicates=${duplicateCount}, invalid=${invalidCount}, truncated=${truncatedCount}`);
    }
    return sanitized;
};

export function normalizeBlueprintPage(data: IBluePrintManager): DesignerBlueprintPage {
    return {
        pageId: data.pageId || IdGenerate.generateId(),
        pageName: data.pageName || '新建页面',
        bpAPMap: data.bpAPMap || {},
        bpLines: data.bpLines || {},
        bpAPLineMap: data.bpAPLineMap || {},
        bpNodeConfigMap: data.bpNodeConfigMap || {},
        bpNodeLayoutMap: data.bpNodeLayoutMap || {},
    };
}

export function loadBlueprintPages(data?: IBluePrintManager | IBluePrintManager[]): DesignerBlueprintPage[] {
    const pages = sanitizeBluePrintPages(Array.isArray(data) ? data : data ? [data] : []);
    return pages.length ? pages.map(normalizeBlueprintPage) : [normalizeBlueprintPage({pageName: '默认页面'})];
}
