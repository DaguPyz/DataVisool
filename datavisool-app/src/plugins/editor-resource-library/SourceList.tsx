/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {EditorCanvasService} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import type {DesignerCatalog} from '@datavisool/sdk/plugin/contracts/designerCatalog';
import './SourceList.less';
import {lazy, Suspense, useState} from "react";
import {Loading} from "@datavisool/ui";
import {IconImage, IconFilm} from '@datavisool/icons';
import DesignerPanelHeader from '@/shared/components/panel-header/DesignerPanelHeader';
import type {PrivateAssetAccess} from '@datavisool/sdk/plugin/contracts/privateAssetAccess';
import type {GlobalModalService} from '@datavisool/sdk/plugin/contracts/globalModal';
import type {ResourceLibraryLifecycle} from './ResourceLibraryLifecycle.ts';

const ImageSource = lazy(() => import('./image-source/ImageSource'));
const VideoSource = lazy(() => import('./video-source/VideoSource'));

export default function SourceList({assets, canvas, catalog, lifecycle, globalModal, onClose}: {
    canvas: EditorCanvasService;
    catalog: DesignerCatalog;
    lifecycle: ResourceLibraryLifecycle;
    assets: PrivateAssetAccess;
    globalModal: GlobalModalService;
    onClose(): void;
}) {
    const uiTranslate = useDataVisoolUITranslate();

    const [activeCategory, setActiveCategory] = useState('image');

    return (
        <div className={'source-library'}>
            <DesignerPanelHeader title={uiTranslate("资源库")} onClose={onClose}/>
            <div className={'source-library-body'}>
                <div className={'source-categorize'}>
                    <button type="button"
                        className={`categorize-item ${activeCategory === 'image' ? 'categorize-item-active' : ''}`}
                        onClick={() => setActiveCategory('image')}
                    >
                        <IconImage variant="solid" size={16}/>
                        <span>{uiTranslate("图片")}</span>
                    </button>
                    <button type="button"
                        className={`categorize-item ${activeCategory === 'video' ? 'categorize-item-active' : ''}`}
                        onClick={() => setActiveCategory('video')}
                    >
                        <IconFilm variant="solid" size={16}/>
                        <span>{uiTranslate("视频")}</span>
                    </button>
                </div>
                <div className={'source-library-content'}>
                    <Suspense fallback={<Loading/>}>
                        {activeCategory === 'image' && <ImageSource assets={assets} canvas={canvas} catalog={catalog} lifecycle={lifecycle} globalModal={globalModal}/>}
                        {activeCategory === 'video' && <VideoSource assets={assets} canvas={canvas} catalog={catalog} lifecycle={lifecycle} globalModal={globalModal}/>}
                    </Suspense>
                </div>
            </div>
        </div>
    );
}
