/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, it, vi} from 'vitest';
import {waitFor} from '@testing-library/react';
import {builtinDefinition, mountBuiltin} from './support/builtinComponentDefinition.ts';

const mocks = vi.hoisted(() => {
    let finishImport!: () => void;
    const importReady = new Promise<void>(resolve => { finishImport = resolve; });
    return {importReady, finishImport, started: false, render: vi.fn(), view: vi.fn()};
});
vi.mock('@/plugins/components/hls-player/HlsPlayerComponent.tsx', async () => {
    mocks.started = true;
    await mocks.importReady;
    return {CanvasView: mocks.view};
});
vi.mock('@/util/ComponentUtil.ts', () => ({default: {createAndRender: mocks.render, captureRelease: () => vi.fn()}}));

it('keeps HLS lazy at registration and cancels a mount before the chunk arrives', async () => {
    expect(builtinDefinition('hls-player').getBaseInfo().compKey).toBe('HlsPlayer');
    expect(mocks.started).toBe(false);
    const abort = new AbortController();
    const creation = mountBuiltin('hls-player', document.createElement('div'), {}, {signal: abort.signal});
    await waitFor(() => expect(mocks.started).toBe(true));
    abort.abort();
    mocks.finishImport();
    await expect(creation).resolves.toBeNull();
    expect(mocks.render).not.toHaveBeenCalled();
});

it('returns exactly the instance exposed by the loaded view', async () => {
    const instance = {destroy: vi.fn(), update: vi.fn()};
    mocks.render.mockResolvedValue(instance);
    const container = document.createElement('div');
    const config = {style: {url: 'initial'}};
    const mounted = await mountBuiltin('hls-player', container, config);
    expect(mocks.render).toHaveBeenCalledWith(container, mocks.view, expect.objectContaining({config}));
    expect(mounted).toBe(instance);
});
