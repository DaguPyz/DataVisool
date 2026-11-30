/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {LocalizedText} from '@/i18n/LocalizedText.tsx';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import React, {ForwardedRef, useEffect, useImperativeHandle, useRef, useState} from 'react';
import {ComponentInfoType} from "@datavisool/sdk/types";
import {IFilterConfigType} from "@datavisool/sdk/types";
import {Loading} from "@datavisool/ui";
import type {DesignerComponentCanvas, DesignerComponentCanvasHost} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';

export interface ScreenReferenceComponentStyle {
    screenId?: string;
}

export interface ScreenReferenceComponentProps {
    base?: ComponentInfoType;
    style?: ScreenReferenceComponentStyle;
    filter?: IFilterConfigType;
}

export interface ScreenReferenceComponentRef {
    updateConfig: (newConfig: ScreenReferenceComponentProps) => void;
    // eslint-disable-next-line @typescript-eslint/ban-types
    setEventHandler: (eventMap: Record<string, Function>) => void;
    changeVisible: (visible: boolean) => void;
}

interface ScreenReferenceViewProps extends ScreenReferenceComponentProps {
    openCanvas: DesignerComponentCanvasHost['openReferencedCanvas'];
    messages: GlobalMessageService;
}

const ScreenReferenceComponent = React.forwardRef(({openCanvas, messages, ...props}: ScreenReferenceViewProps,
                                                   ref: ForwardedRef<ScreenReferenceComponentRef>) => {
    const uiTranslate = useDataVisoolUITranslate();
    const [config, setConfig] = useState<ScreenReferenceComponentProps>({...props});
    const [visible, setVisible] = useState(true);
    // eslint-disable-next-line @typescript-eslint/ban-types
    const eventHandlerMap = useRef<Record<string, Function>>({});
    const [loadedTarget, setLoadedTarget] = useState<{screenId: string; componentId: string; canvas: DesignerComponentCanvas} | null>(null);
    const [errorTarget, setErrorTarget] = useState<{screenId: string; componentId: string} | null>(null);
    const screenId = config.style?.screenId || '';
    const componentId = config.base?.id ?? '';

    useImperativeHandle(ref, () => ({
        updateConfig: (newConfig) => setConfig({...newConfig}),
        setEventHandler: (eventMap) => eventHandlerMap.current = eventMap,
        changeVisible: (visible) => setVisible(visible)
    }));

    useEffect(() => {
        const request = new AbortController();
        setLoadedTarget(null);
        setErrorTarget(null);
        if (screenId) {
            void openCanvas(screenId, request.signal).then(canvas => {
                if (!request.signal.aborted) setLoadedTarget({screenId, componentId, canvas});
            }).catch(error => {
                if (request.signal.aborted) return;
                console.error(error);
                setErrorTarget({screenId, componentId});
                messages.error(<LocalizedText source="大屏引用失败"/>);
            });
        }
        return () => request.abort();
    }, [screenId, componentId, openCanvas, messages]);

    if (!visible)
        return null;
    if (!screenId)
        return <div style={{display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#b0b0b0'}}>{uiTranslate("请引用大屏")}</div>;
    if (errorTarget?.screenId === screenId && errorTarget.componentId === componentId)
        return <div role="alert">{uiTranslate("大屏引用失败")}</div>;
    if (!loadedTarget || loadedTarget.screenId !== screenId || loadedTarget.componentId !== componentId)
        return <Loading/>;

    const {canvas} = loadedTarget;
    const {width, height} = canvas.readSize();
    const globalFilter = canvas.readFilterStyle();
    return (
        <>
            {visible && <div style={{...{height: '100%', overflow: 'hidden'}}}>
                <div style={{width, height, background: 'rgba(28,28,28,0)', overflow: 'hidden', position: "relative", ...globalFilter}}>
                    {canvas.render()}
                </div>
            </div>}
        </>
    );
});

export default ScreenReferenceComponent;
