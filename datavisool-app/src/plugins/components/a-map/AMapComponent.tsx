/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {LocalizedText} from '@datavisool/ui/basic';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import React, {ForwardedRef, useCallback, useEffect, useImperativeHandle, useRef, useState} from 'react';
import "@amap/amap-jsapi-types";
import "./AMapComponent.less";
import mapLoader from "./MapLoader.ts";
import {ComponentInfoType} from "@datavisool/sdk/types";
import {IFilterConfigType} from "@datavisool/sdk/types";
import {SafeEvalUtil} from "@/util/SafeEvalUtil.ts";
import {createDesignerReactView} from '@/shared/designer/createDesignerReactView.tsx';

export interface AMapComponentStyle {
    key?: string;
    securityJsCode?: string;
    customCode?: string;
}

export interface AMapComponentProps {
    base?: ComponentInfoType;
    style?: AMapComponentStyle;
    filter?: IFilterConfigType;
}

export interface AMapComponentRef {
    updateConfig: (newConfig: AMapComponentProps) => void;
    setEventHandler: (eventMap: Record<string, (...args: unknown[]) => void>) => void;
    destroy: () => void;
}

interface AMapViewProps extends AMapComponentProps {
    globalMessage: GlobalMessageService;
}

const AMapComponent = React.forwardRef(({globalMessage, ...props}: AMapViewProps, ref: ForwardedRef<AMapComponentRef>) => {
    const uiTranslate = useDataVisoolUITranslate();
    const [config, setConfig] = useState<AMapComponentProps>({...props});
    const mapContainerRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<AMap.Map>();
    const disposed = useRef(false);
    const eventHandlerMap = useRef<Record<string, (...args: unknown[]) => void>>({});
    const destroyMap = useCallback(() => {
        const map = mapRef.current;
        mapRef.current = undefined;
        map?.destroy?.();
    }, []);

    useImperativeHandle(ref, () => ({
        updateConfig: (newConfig) => setConfig({...newConfig}),
        setEventHandler: (eventMap) => eventHandlerMap.current = eventMap,
        destroy() {
            disposed.current = true;
            eventHandlerMap.current = {};
            destroyMap();
        },
    }));

    useEffect(() => {
        let current = true;
        const {key = '', securityJsCode = ''} = config.style ?? {};
        void mapLoader.load(key, securityJsCode, globalMessage).then((AMap) => {
            const container = mapContainerRef.current;
            if (!current || disposed.current || !AMap || !container) return;
            const code = config.style?.customCode;
            const fun = SafeEvalUtil.run(code);
            if (typeof fun === 'function') {
                mapRef.current = fun(container, AMap, eventHandlerMap);
            } else {
                globalMessage.error(<LocalizedText source={"自定义代码错误,请检查"}/>);
            }
        });
        return () => {
            current = false;
            destroyMap();
        };
    }, [config, destroyMap, globalMessage]);

    return (
        <div className={'a-map'} ref={mapContainerRef}>
            {(config.style?.key && config.style?.securityJsCode) ? undefined :
                <div className={'no-key-message'} style={{display: 'flex', alignItems: 'center'}}>{uiTranslate("请配置Key和密钥")}</div>}
        </div>
    );
});

export const CanvasView = createDesignerReactView(AMapComponent);
