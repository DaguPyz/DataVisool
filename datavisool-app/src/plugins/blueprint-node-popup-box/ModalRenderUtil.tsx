/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useEffect, useMemo, useRef, useState} from "react";
import type {BlueprintNodeRuntimeScene} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import {Dialog} from "@datavisool/ui";
import type {ILayerItem} from "@datavisool/sdk/types";
import {cloneDeep} from "lodash";
import "./ModalRenderUtil.less";

type ModalWrapperOptions = {
    background?: string;
    title?: string;
    titleColor?: string;
    nodeId?: string;
};

type ICoordinates = {
    x: number;
    y: number;
};

function getGroupLayerIds(groupId: string, layerConfigs: ReturnType<BlueprintNodeRuntimeScene['readLayers']>): string[] {
    const root = layerConfigs[groupId];
    if (!root) return [];
    const result: string[] = root.id ? [root.id] : [];
    const visited = new Set<string>();
    const visitSiblings = (firstId?: string) => {
        let id = firstId;
        while (id && !visited.has(id)) {
            const layer = layerConfigs[id];
            if (!layer) return;
            visited.add(id);
            if (layer.id) result.push(layer.id);
            if (layer.childHeader) visitSiblings(layer.childHeader);
            id = layer.next;
        }
    };
    visitSiblings(root.childHeader);
    return result;
}

const ModalComponentContainer = ({layer, scene}: {layer: ILayerItem; scene: BlueprintNodeRuntimeScene}) => {
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (layer.id && containerRef.current)
            return scene.mountLayer(layer.id, containerRef.current);
    }, [layer.id, scene]);

    return (
        <div ref={containerRef} style={{
            position: 'absolute',
            width: layer.width,
            height: layer.height,
            transform: `translate(${layer.x!}px, ${layer.y!}px)`,
        }}/>
    )
}

const buildModalComponents = (nodeId: string, datumCoordinates: ICoordinates, scene: BlueprintNodeRuntimeScene) => {
    const layerConfigs = scene.readLayers();
    const layer = layerConfigs[nodeId];
    if (!layer)
        return;
    let componentIds = [nodeId];
    if (layer.type === 'group')
        componentIds = getGroupLayerIds(nodeId, layerConfigs).filter(id => id !== nodeId);
    componentIds = componentIds.filter(id => layerConfigs[id].type !== 'group');
    const layers = componentIds.map(id => {
        const newLayer: ILayerItem = cloneDeep(layerConfigs[id]);
        newLayer.x = newLayer.x! - datumCoordinates.x;
        newLayer.y = newLayer.y! - datumCoordinates.y;
        return newLayer;
    }).sort((a, b) => a.order! - b.order!);

    const components = [];
    for (let i = 0; i < layers.length; i++) {
        const layer = layers[i];
        components.push(
            <ModalComponentContainer key={`modal_${layer.id}`} layer={layer} scene={scene}/>
        )
    }
    return components;
}

type ModalWrapperProps = {
    options: ModalWrapperOptions;
    scene: BlueprintNodeRuntimeScene;
    size: {width: number; height: number; x: number; y: number};
    onDestroy: () => void;
};

export const ModalWrapper: React.FC<ModalWrapperProps> = ({options, scene, size, onDestroy}) => {
    const {title, titleColor = '#fff', background = '#1f1f1f'} = options;
    const {width, height, x, y} = size;

    const [visible, setVisible] = useState(true);
    const modalRef = useRef<HTMLDivElement | null>(null);

    const Components = useMemo(() => {
        return buildModalComponents(options.nodeId ?? '', {x, y}, scene) ?? null;
    }, [scene, options.nodeId, x, y]);

    const handleClose = () => {
        setVisible(false);
    };

    useEffect(() => {
        if (visible)
            return undefined;
        const timer = window.setTimeout(onDestroy, 220);
        return () => window.clearTimeout(timer);
    }, [onDestroy, visible]);

    return <Dialog
        open={visible}
        title={title}
        hideHeader
        showClose={false}
        centered={true}
        mask
        onClose={handleClose}
        width={'auto'}
        className="popup-box-dialog"
        bodyClassName="popup-box-dialog-body"
    >
        <div style={{background, borderRadius: 4, overflow: "hidden"}}>
            {title ? (
                <div style={{padding: 15, color: titleColor, background}}>
                    <span>{title}</span>
                </div>
            ) : null}
            <div ref={modalRef} style={{width, height, position: "relative", background}}>
                {Components}
            </div>
        </div>
    </Dialog>;
};
