/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {fireEvent, waitFor} from '@testing-library/react';
import {expect, it, vi} from 'vitest';
import {ComponentControllerHost} from '@/plugins/designer-runtime/internal/framework/core/ComponentControllerHost.ts';
import type {DesignerReactController} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {startCanvasContextMenuFixture} from './support/contextMenuFixture.ts';

import {mountBuiltin} from './support/builtinComponentDefinition.ts';

vi.mock('hls.js', () => ({default: class Hls {
    static isSupported() { return false; }
}}));

it('renders the lazy HLS player and delivers its click event', async () => {
    const application = await startCanvasContextMenuFixture();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const executor = {triggerComponentEvent: vi.fn()};
    let controller: DesignerReactController | null = null;
    try {
        const config = {base: {id: 'hls-player'}, style: {url: ''}} as any;
        controller = await mountBuiltin('hls-player', container, config, {
            emit: (event, value) => executor.triggerComponentEvent('hls-player', event, value, 3),
        });
        expect(controller).not.toBeNull();
        if (!controller) return;
        controller.bindHost(new ComponentControllerHost(controller));
        await waitFor(() => expect(container.querySelector('video')).not.toBeNull());
        controller.registerEvent();
        fireEvent.click(container.querySelector('video')!);
        expect(executor.triggerComponentEvent).toHaveBeenCalledWith('hls-player', 'click', config, 3);
        controller.destroy();
        await waitFor(() => expect(container.querySelector('video')).toBeNull());
    } finally {
        controller?.destroy();
        container.remove();
        await application.stop();
    }
});
