/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {useCallback, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject} from 'react';

const zoomLevels = [0.5, 0.65, 0.8, 1, 1.25, 1.5];
const initialZoom = zoomLevels.indexOf(1);

function centerOf(element: HTMLElement, relativeTo: DOMRect) {
    const box = element.getBoundingClientRect();
    return {x: box.left + box.width / 2 - relativeTo.left, y: box.top + box.height / 2 - relativeTo.top};
}

export function usePluginCanvas(graph: object, root: RefObject<HTMLDivElement>) {
    const viewport = useRef<HTMLDivElement>(null);
    const world = useRef<HTMLDivElement>(null);
    const stage = useRef<HTMLDivElement>(null);
    const [zoomIndex, setZoomIndex] = useState(initialZoom);
    const zoom = zoomLevels[zoomIndex];
    const previous = useRef<{x: number; y: number; zoom: number}>();
    const anchor = useRef<{node: HTMLElement; x: number; y: number}>();
    const drag = useRef<{id: number; x: number; y: number; left: number; top: number}>();

    const layout = useCallback(() => {
        const frame = viewport.current;
        const space = world.current;
        const map = stage.current;
        if (!frame || !space || !map || !root.current) return;
        const width = frame.clientWidth;
        const height = frame.clientHeight;
        const bounds = map.getBoundingClientRect();
        const origin = centerOf(root.current, bounds);
        const last = previous.current;
        let left = origin.x;
        let top = origin.y;
        if (last) {
            left += (frame.scrollLeft - last.x) * zoom / last.zoom;
            top += (frame.scrollTop - last.y) * zoom / last.zoom;
        }
        if (anchor.current?.node.isConnected) {
            const {node, x, y} = anchor.current;
            const point = centerOf(node, bounds);
            left = point.x + width / 2 - x;
            top = point.y + height / 2 - y;
        }
        anchor.current = undefined;
        previous.current = {...origin, zoom};
        // Leave enough room to pan any node to the center, including the outermost leaves.
        space.style.width = Math.ceil(width + bounds.width) + 'px';
        space.style.height = Math.ceil(height + bounds.height) + 'px';
        map.style.left = width / 2 + 'px';
        map.style.top = height / 2 + 'px';
        frame.scrollTo(left, top);
    }, [root, zoom]);

    useLayoutEffect(() => {
        layout();
    }, [graph, layout]);

    useLayoutEffect(() => {
        const observer = new ResizeObserver(layout);
        if (viewport.current) observer.observe(viewport.current);
        if (stage.current) observer.observe(stage.current);
        return () => observer.disconnect();
    }, [layout]);

    function keepInPlace(node: HTMLElement) {
        if (viewport.current) anchor.current = {node, ...centerOf(node, viewport.current.getBoundingClientRect())};
    }

    function center() {
        anchor.current = undefined;
        previous.current = undefined;
        layout();
    }

    function reset() {
        center();
        setZoomIndex(initialZoom);
    }

    function startDrag(event: PointerEvent<HTMLDivElement>) {
        if (event.pointerType !== 'mouse' || event.button !== 0 || (event.target as Element).closest('button')) return;
        const frame = event.currentTarget;
        drag.current = {id: event.pointerId, x: event.clientX, y: event.clientY, left: frame.scrollLeft, top: frame.scrollTop};
        frame.setPointerCapture(event.pointerId);
        frame.dataset.dragging = 'true';
    }

    function moveDrag(event: PointerEvent<HTMLDivElement>) {
        const start = drag.current;
        if (start?.id !== event.pointerId) return;
        event.currentTarget.scrollTo(start.left + start.x - event.clientX, start.top + start.y - event.clientY);
    }

    function endDrag(event: PointerEvent<HTMLDivElement>) {
        if (drag.current?.id !== event.pointerId) return;
        drag.current = undefined;
        delete event.currentTarget.dataset.dragging;
    }

    const changeZoom = (delta: number) => setZoomIndex(value => Math.max(0, Math.min(zoomLevels.length - 1, value + delta)));
    return {
        viewport, world, stage, zoom, keepInPlace, center, reset, changeZoom,
        canZoomOut: zoomIndex > 0, canZoomIn: zoomIndex < zoomLevels.length - 1,
        onPointerDown: startDrag, onPointerMove: moveDrag, onLostPointerCapture: endDrag,
    };
}
