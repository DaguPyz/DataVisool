/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {createElement} from "react";
import {createRoot} from "react-dom/client";
import {GlobalMessageContext} from "@/shared/feedback/GlobalMessageContext.ts";
import type {BPPopupBoxNodeConfig, BlueprintNodeRuntimeScene} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';

type ModalRenderOptions = Pick<BPPopupBoxNodeConfig, 'background' | 'title' | 'titleColor' | 'nodeId'>;

const calculateModalSize = (options: ModalRenderOptions, layerConfigs: ReturnType<BlueprintNodeRuntimeScene['readLayers']>) => {
    const {nodeId} = options;
    const layer = layerConfigs[nodeId];
    if (!layer)
        return {width: 500, height: 500, x: 0, y: 0};
    let width = 500, height = 500, x = 0, y = 0;
    if (layer.type === 'group') {
        const bounds = {minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity};
        const visited = new Set<string>();
        const group = layerConfigs[nodeId];
        const visitSiblings = (firstId?: string) => {
            let id = firstId;
            while (id && !visited.has(id)) {
                const child = layerConfigs[id];
                if (!child) return;
                visited.add(id);
                if (child.type !== 'group') {
                    bounds.minX = Math.min(bounds.minX, child.x ?? Infinity);
                    bounds.minY = Math.min(bounds.minY, child.y ?? Infinity);
                    bounds.maxX = Math.max(bounds.maxX, (child.x ?? -Infinity) + (child.width ?? 0));
                    bounds.maxY = Math.max(bounds.maxY, (child.y ?? -Infinity) + (child.height ?? 0));
                }
                if (child.childHeader) visitSiblings(child.childHeader);
                id = child.next;
            }
        };
        visitSiblings(group?.childHeader);
        const groupBox = Number.isFinite(bounds.minX) && Number.isFinite(bounds.minY)
            ? {minX: bounds.minX, minY: bounds.minY, width: bounds.maxX - bounds.minX, height: bounds.maxY - bounds.minY}
            : {minX: 0, minY: 0, width: 0, height: 0};
        width = groupBox.width;
        height = groupBox.height;
        x = groupBox.minX;
        y = groupBox.minY;
    } else {
        width = layer.width!;
        height = layer.height!;
        x = layer.x!;
        y = layer.y!;
    }
    return {width, height, x, y};
};

export async function showModal(
    options: ModalRenderOptions,
    scene: BlueprintNodeRuntimeScene,
    globalMessage: GlobalMessageService | undefined,
    isActive: () => boolean,
    trackPopup: (destroy: () => void) => () => void,
): Promise<void> {
    if (!isActive()) return;
    const size = calculateModalSize(options, scene.readLayers());
    const {ModalWrapper} = await import('./ModalRenderUtil.tsx');
    if (!isActive()) return;
    const container = document.createElement('div');
    const root = createRoot(container);
    let destroyed = false;
    const destroy = () => {
        if (destroyed) return;
        destroyed = true;
        try { root.unmount(); }
        finally {
            try { container.remove(); }
            finally { unregister(); }
        }
    };
    const unregister = trackPopup(destroy);

    try {
        document.body.appendChild(container);
        const view = createElement(ModalWrapper, {options, scene, size, onDestroy: destroy});
        root.render(createElement(GlobalMessageContext.Provider, {value: globalMessage}, view));
    } catch (error) {
        try {
            destroy();
        } catch (cleanupError) {
            throw new AggregateError([error, cleanupError], 'Failed to render and clean up blueprint popup.');
        }
        throw error;
    }
}
