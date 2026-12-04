/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {render} from '@testing-library/react';
import type {DesignerReactController} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {DesignerMode, type ComponentBaseProps} from '@datavisool/sdk/types';
import {createElement, createRef} from 'react';
import {vi} from 'vitest';
import {builtinDefinition} from './builtinComponentDefinition.ts';

export class G2PlotFixture {
    static latest: G2PlotFixture;
    readonly events = new Map<string, (event?: unknown) => void>();
    readonly chart = {getCanvas: vi.fn(() => ({findAll: (_: (element: any) => boolean): any[] => []}))};
    readonly render = vi.fn();
    readonly destroy = vi.fn();
    readonly changeData = vi.fn();
    readonly update = vi.fn((options: unknown) => { this.options = options; });
    readonly on = vi.fn((name: string, handler: (event?: unknown) => void) => this.events.set(name, handler));

    constructor(readonly container: HTMLElement, public options: unknown) {
        G2PlotFixture.latest = this;
    }

    emit(name: string, event?: unknown) {
        this.events.get(name)?.(event);
    }
}

export async function renderG2PlotFixture(plugin: string, config: ComponentBaseProps) {
    const definition = builtinDefinition(plugin);
    const {default: View} = await definition.loadView();
    const container = document.createElement('div');
    const ref = createRef<DesignerReactController>();
    const {unmount} = render(createElement(View, {
        ref, container, config, mode: DesignerMode.PREVIEW,
        eventIds: definition.eventIds, behavior: definition.behavior,
        emit(event, payload) {
            const controller = ref.current;
            if (controller) controller.bpExecutor?.triggerComponentEvent(
                controller.config?.base?.id ?? '', event, payload, controller.index,
            );
        },
    }), {container});
    const controller = ref.current;
    if (!controller) throw new Error(`Missing ${plugin} React instance`);
    return {controller, plot: G2PlotFixture.latest, unmount};
}
