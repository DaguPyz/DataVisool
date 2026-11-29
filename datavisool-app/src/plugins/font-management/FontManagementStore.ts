/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {BaseResourceStore, IBaseResource} from "@/shared/resources/BaseResourceStore.ts";
import {createElement} from "react";
import {LocalizedText} from "@/i18n/LocalizedText.tsx";
import AssetUrlUtil from "@/util/AssetUrlUtil.ts";

const liveText = (source: string) => createElement(LocalizedText, {source});

export interface IFont extends IBaseResource {
    key?: string;
    name?: string;
    url?: string;
}

export class FontManagementStore extends BaseResourceStore<IFont> {
    getListApiUrl = '/api/font/pageList';
    deleteApiUrl = '/api/font/batchDel';
    updateApiUrl = '/api/font/update';
    protected retainSearchValue = true;
    private readonly previewFonts = new Set<FontFace>();

    init() {
        this.pageData.size = 12;
        super.init();
    }

    destroy() {
        super.destroy();
        for (const font of this.previewFonts) document.fonts.delete(font);
        this.previewFonts.clear();
        this.pageData.size = 12;
    }

    protected processRecords(records: IFont[]) {
        super.processRecords(records);
        const context = this.captureRequestContext();
        // 异步加载字体
        records.forEach(item => {
            if (item.name && item.url) {
                const fontUrl = AssetUrlUtil.toLoadableUrl(item.url);
                const font = new FontFace(item.name, `url("${fontUrl}")`);
                font.load().then((loadedFont) => {
                    if (this.isRequestContextCurrent(context)) {
                        document.fonts.add(loadedFont);
                        this.previewFonts.add(loadedFont);
                    }
                }).catch(e => console.error(`Failed to load font ${item.name}`, e));
            }
        })
    }

    uploadFont = (files: File[], id?: string, onProgress?: (percent: number) => void): Promise<boolean> => {
        if (!this.services.canOperate()) return Promise.resolve(false);
        return new Promise((resolve) => {
            const formData = new FormData();
            files.forEach(file => {
                formData.append('fontFile', file);
            });
            id && formData.append('id', id);

            this.services.upload<boolean>('/api/font/upload', formData, {
                onProgress, loadingText: '正在上传字体...',
            }).then(data => {
                if (data !== true && data !== null) this.services.globalMessage.error(liveText('上传失败'));
                resolve(data === true);
            }).catch(error => {
                this.services.globalMessage.error(liveText('上传失败'));
                console.error(error);
                resolve(false);
            });
        });
    }
}

