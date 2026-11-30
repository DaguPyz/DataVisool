/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import React from 'react';
import {act, cleanup, render} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import {DesignerMode} from '@datavisool/sdk/types';
import {markComponentPending, markComponentReady} from '@/plugins/designer-runtime/internal/designer/blueprint/util/ComponentLoadTracker';

vi.mock('@/plugins/designer-runtime/internal/designer/left/layer-list/CanvasRender.ts', () => ({default: {buildCanvasComponents: () => null}}));
import {createComponentCanvasHost, readRepeatedCanvasManager} from "@/plugins/designer-runtime/internal/framework/core/componentCanvasHost.ts";
import LoopContainer from '@/plugins/loop-container/LoopContainer';

const originalEnv = Object.getOwnPropertyDescriptor(window, 'DATAVISOOL_ENV');
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    if (originalEnv) Object.defineProperty(window, 'DATAVISOOL_ENV', originalEnv);
    else delete (window as any).DATAVISOOL_ENV;
});

it('emits loaded once when a late loop child reports readiness', () => {
    vi.useFakeTimers();
    (window as any).DATAVISOOL_ENV = {mode: DesignerMode.PREVIEW};
    const triggerComponentEvent = vi.fn();
    const controller = {config: {base: {id: 'child', type: 'BaseText'}}, index: 2};
    const owner = {};
    const loop = {};
    const canvas = createComponentCanvasHost(owner as never, loop as never).createRepeatedCanvas({}, {id: 'loop', name: 'Loop'});
    const manager = readRepeatedCanvasManager(loop)!;
    manager.layerManager.controllers = {child: controller, child_2: controller} as never;
    manager.bpExecutor.triggerComponentEvent = triggerComponentEvent;
    markComponentPending(controller as any);
    const view = render(<LoopContainer {...({base: {id: 'loop'}, data: {value: []}, style: {}, canvas} as any)}/>);
    act(() => vi.advanceTimersByTime(5200));
    expect(triggerComponentEvent).not.toHaveBeenCalled();
    act(() => markComponentReady(manager, controller as any));
    expect(triggerComponentEvent.mock.calls).toEqual([['child', 'loaded', controller.config, 2]]);
    act(() => markComponentReady(manager, controller as any));
    expect(triggerComponentEvent).toHaveBeenCalledOnce();
    view.unmount();
    canvas.dispose();
});
