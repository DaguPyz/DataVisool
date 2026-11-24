/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import AMapLoader from "@amap/amap-jsapi-loader";
import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {createElement} from 'react';
import {LocalizedText} from '@/i18n/LocalizedText.tsx';

const liveText = (source: string) => createElement(LocalizedText, {source});

class MapLoader {

    loadPromise: Promise<Window["AMap"] | null> | null = null;

    public async load(key: string, securityJsCode: string, globalMessage: GlobalMessageService): Promise<Window["AMap"] | null> {
        if (window.AMap) {
            return window.AMap;
        } else {
            if (!securityJsCode || securityJsCode === "")
                globalMessage.info(liveText('缺少安全密钥'))
            window._AMapSecurityConfig = {
                securityJsCode: securityJsCode,
            };

            if (this.loadPromise)
                return this.loadPromise;
            this.loadPromise = new Promise<Window["AMap"] | null>((resolve) => {
                AMapLoader.load({
                    key: key,
                    version: "2.0",
                    plugins: ["AMap.Scale"],
                    Loca: {
                        "version": '2.0.0'
                    }
                }).then((AMap) => {
                    if (AMap) {
                        window.AMap = AMap;
                        window.AMap_Key = key;
                        window.AMap_securityJsCode = securityJsCode;
                        resolve(AMap);
                    } else {
                        globalMessage.error(liveText('地图加载失败...'))
                        this.loadPromise = null;
                        resolve(null);
                    }
                }).catch(() => {
                    this.loadPromise = null;
                    resolve(null);
                });
            });
            return this.loadPromise;
        }
    }
}

const mapLoader = new MapLoader();
export default mapLoader;
