/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {LocalizedText} from '@/i18n/LocalizedText.tsx';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import React, {ForwardedRef, useEffect, useImperativeHandle, useRef, useState} from 'react';
import canvasRender from "@/plugins/designer-runtime/internal/designer/left/layer-list/CanvasRender.ts";
import {ComponentInfoType} from "@datavisool/sdk/types";
import {IFilterConfigType} from "@datavisool/sdk/types";
import {DesignerMode} from "@datavisool/sdk/types";
import {Loading} from "@datavisool/ui";
import type DesignerProjectView from "@/plugins/designer-runtime/internal/designer/loader/DesignerProjectView.ts";
import type {ProjectLoadBinding} from '@datavisool/sdk/plugin/contracts/projectLoading';
import type DesignerRuntimeContext from '@/plugins/designer-runtime/internal/DesignerRuntimeContext.ts';

export interface ScreenReferenceComponentStyle {
    screenId?: string;
}

export interface ScreenReferenceComponentProps {
    base?: ComponentInfoType;
    style?: ScreenReferenceComponentStyle;
    filter?: IFilterConfigType;
    /** Runtime-only binding supplied by the owning renderer; never persisted. */
    runtimeContext?: DesignerRuntimeContext;
    loadingStrategy?: ProjectLoadBinding;
}

export interface ScreenReferenceComponentRef {
    updateConfig: (newConfig: ScreenReferenceComponentProps) => void;
    // eslint-disable-next-line @typescript-eslint/ban-types
    setEventHandler: (eventMap: Record<string, Function>) => void;
    changeVisible: (visible: boolean) => void;
}

const ScreenReferenceComponent = React.forwardRef((props: ScreenReferenceComponentProps,
                                                   ref: ForwardedRef<ScreenReferenceComponentRef>) => {
    const uiTranslate = useDataVisoolUITranslate();
    const [config, setConfig] = useState<ScreenReferenceComponentProps>({...props});
    const [visible, setVisible] = useState(true);
    // eslint-disable-next-line @typescript-eslint/ban-types
    const eventHandlerMap = useRef<Record<string, Function>>({});
    const [loadedTarget, setLoadedTarget] = useState<{screenId: string; componentId: string} | null>(null);
    const [errorTarget, setErrorTarget] = useState<{screenId: string; componentId: string} | null>(null);
    const designerLoaderRef = useRef<DesignerProjectView | null>(null);
    const {runtimeContext, loadingStrategy} = props;
    const screenId = config.style?.screenId || '';
    const componentId = config.base?.id ?? '';

    useImperativeHandle(ref, () => ({
        updateConfig: (newConfig) => setConfig({...newConfig}),
        setEventHandler: (eventMap) => eventHandlerMap.current = eventMap,
        changeVisible: (visible) => setVisible(visible)
    }));

    useEffect(() => {
        let disposed = false;
        let loader: DesignerProjectView | null = null;
        let cleaned = false;
        const cleanupLoader = () => {
            if (cleaned || !loader) return;
            cleaned = true;
            loader.cancelLoad();
            loader.designerManager.destroy();
            if (designerLoaderRef.current === loader) designerLoaderRef.current = null;
        };
        setLoadedTarget(null);
        setErrorTarget(null);
        if (screenId) {
            void (async () => {
                const {default: Loader} = await import('../../designer/loader/DesignerProjectView.ts');
                if (disposed) return;
                if (!loadingStrategy || !runtimeContext) throw new Error('大屏引用缺少所属项目的加载插件');
                const mode = loadingStrategy.mode === DesignerMode.EDIT ? DesignerMode.PREVIEW : loadingStrategy.mode;
                loader = new Loader(mode, runtimeContext, loadingStrategy);
                designerLoaderRef.current = loader;
                await loader.simpleLoad(screenId);
                if (disposed) return;
                setLoadedTarget({screenId, componentId});
            })().catch(error => {
                if (disposed) return;
                cleanupLoader();
                console.error(error);
                setErrorTarget({screenId, componentId});
                runtimeContext?.globalMessage?.error(<LocalizedText source="大屏引用失败"/>);
            });
        }
        return () => {
            disposed = true;
            cleanupLoader();
        };
    }, [screenId, componentId, runtimeContext, loadingStrategy]);

    if (!visible)
        return null;
    if (!screenId)
        return <div style={{display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#b0b0b0'}}>{uiTranslate("请引用大屏")}</div>;
    if (errorTarget?.screenId === screenId && errorTarget.componentId === componentId)
        return <div role="alert">{uiTranslate("大屏引用失败")}</div>;
    if (!loadedTarget || loadedTarget.screenId !== screenId || loadedTarget.componentId !== componentId)
        return <Loading/>;

    const referencedManager = designerLoaderRef.current!.designerManager;
    const {width, height} = referencedManager.canvasManager.canvasConfig;
    const globalFilter = referencedManager.globalFilterManger.getFilterStyle();
    return (
        <>
            {visible && <div style={{...{height: '100%', overflow: 'hidden'}}}>
                <div style={{width, height, background: 'rgba(28,28,28,0)', overflow: 'hidden', position: "relative", ...globalFilter}}>
                    {canvasRender.buildCanvasComponents(referencedManager, "screen-reference")}
                </div>
            </div>}
        </>
    );
});

export default ScreenReferenceComponent;
