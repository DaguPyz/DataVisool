/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, it, vi} from 'vitest';
import {waitFor} from '@testing-library/react';
import {mountBuiltin} from './support/builtinComponentDefinition.ts';

const mocks = vi.hoisted(() => {
    let finishRender!: (value: any) => void;
    const renderReady = new Promise<any>(resolve => { finishRender = resolve; });
    return {renderReady, finishRender, render: vi.fn(), release: vi.fn()};
});
vi.mock('@/plugins/components/hls-player/HlsPlayerComponent.tsx', () => ({CanvasView: () => null}));
vi.mock('@/util/ComponentUtil.ts', () => ({default: {createAndRender: mocks.render, captureRelease: (container: HTMLElement) => () => mocks.release(container)}}));

it('releases the pending HLS root and ignores a ref received after cancellation', async () => {
    mocks.render.mockReturnValue(mocks.renderReady);
    const container = document.createElement('div');
    const abort = new AbortController();
    const creation = mountBuiltin('hls-player', container, {style: {url: 'initial'}}, {signal: abort.signal});
    await waitFor(() => expect(mocks.render).toHaveBeenCalledOnce());
    abort.abort();
    mocks.finishRender({update: vi.fn()});
    await expect(creation).resolves.toBeNull();
    expect(mocks.release).toHaveBeenCalledWith(container);
});
