/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useCallback, useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent} from 'react';
import type {BPWorkspaceUIStore} from './BPWorkspaceUIStore.ts';

/** Resizes the floating property panel while restoring global pointer styles. */
export default function useBPPanelResize(panelState: BPWorkspaceUIStore) {
    const resizeRef = useRef<{
        startX: number;
        startWidth: number;
        cursor: string;
        userSelect: string;
    } | null>(null);

    const moveResize = useCallback((event: PointerEvent) => {
        const state = resizeRef.current;
        if (!state)
            return;
        const width = state.startWidth + state.startX - event.clientX;
        panelState.setRightWidth(width);
    }, [panelState]);

    const stopResize = useCallback(() => {
        if (!resizeRef.current)
            return;
        const {cursor, userSelect} = resizeRef.current;
        resizeRef.current = null;
        document.body.style.cursor = cursor;
        document.body.style.userSelect = userSelect;
        window.removeEventListener('pointermove', moveResize);
        window.removeEventListener('pointerup', stopResize);
        window.removeEventListener('pointercancel', stopResize);
        window.removeEventListener('blur', stopResize);
    }, [moveResize]);

    const startResize = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
        if (event.button !== 0)
            return;
        event.preventDefault();
        event.stopPropagation();
        stopResize();
        const panelWidth = event.currentTarget.parentElement?.getBoundingClientRect().width;
        resizeRef.current = {
            startX: event.clientX,
            startWidth: panelWidth || panelState.rightWidth,
            cursor: document.body.style.cursor,
            userSelect: document.body.style.userSelect,
        };
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
        window.addEventListener('pointermove', moveResize);
        window.addEventListener('pointerup', stopResize);
        window.addEventListener('pointercancel', stopResize);
        window.addEventListener('blur', stopResize);
    }, [moveResize, stopResize, panelState]);

    useLayoutEffect(() => stopResize, [stopResize]);

    return startResize;
}
