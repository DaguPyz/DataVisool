/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, it, vi} from 'vitest';
import {waitFor} from '@testing-library/react';
import {DesignerMode} from '@datavisool/sdk/types';
import {builtinDefinition, mountBuiltin} from './support/builtinComponentDefinition.ts';

const model = vi.hoisted(() => {
    let resolve!: () => void;
    const gate = new Promise<void>(finish => { resolve = finish; });
    return {gate, resolve, started: false, view: vi.fn(), render: vi.fn(), release: vi.fn()};
});
vi.mock('@/plugins/components/3d-model/ThreeModelComponent.tsx', async () => {
    model.started = true;
    await model.gate;
    return {CanvasView: model.view};
});
vi.mock('@/util/ComponentUtil.ts', () => ({default: {createAndRender: model.render, captureRelease: (container: HTMLElement) => () => model.release(container)}}));

it('loads on demand and skips a cancelled scene while letting another mount use the same module', async () => {
    const definition = builtinDefinition('3d-model');
    expect(definition.getBaseInfo().compKey).toBe('ThreeModel');
    expect(model.started).toBe(false);
    const abort = new AbortController();
    const discarded = mountBuiltin('3d-model', document.createElement('div'), {}, {signal: abort.signal});
    const activeContainer = document.createElement('div');
    const config = {style: {source: {url: 'model.glb'}}};
    const instance = {update: vi.fn(), destroy: vi.fn()};
    model.render.mockResolvedValue(instance);
    const active = mountBuiltin('3d-model', activeContainer, config);
    await waitFor(() => expect(model.started).toBe(true));
    abort.abort();
    model.resolve();
    await expect(discarded).resolves.toBeNull();
    await expect(active).resolves.toBe(instance);
    expect(model.render).toHaveBeenCalledOnce();
    expect(model.render).toHaveBeenCalledWith(activeContainer, expect.anything(), expect.objectContaining({config}));
});

it('skips the renderer import for an already cancelled mount', async () => {
    const {mountReactComponent} = await import('@/plugins/designer-runtime/internal/framework/core/mountReactComponent.ts');
    const loadView = vi.fn();
    const definition = {...builtinDefinition('3d-model'), loadView};
    const abort = new AbortController();
    abort.abort();
    await expect(mountReactComponent(definition, {
        container: document.createElement('div'), config: {}, mode: DesignerMode.PREVIEW, emit: vi.fn(),
    }, abort.signal)).resolves.toBeNull();
    expect(loadView).not.toHaveBeenCalled();
});

it.each([false, true])('handles a rejected chunk after cancellation=%s', async (cancelled) => {
    const {mountReactComponent} = await import('@/plugins/designer-runtime/internal/framework/core/mountReactComponent.ts');
    let reject!: (error: Error) => void;
    const loadView = () => new Promise<never>((_, fail) => { reject = fail; });
    const definition = {...builtinDefinition('3d-model'), loadView};
    const abort = new AbortController();
    const creating = mountReactComponent(definition, {
        container: document.createElement('div'), config: {}, mode: DesignerMode.PREVIEW, emit: vi.fn(),
    }, abort.signal);
    if (cancelled) abort.abort();
    const failure = new Error('3D renderer unavailable');
    reject(failure);
    if (cancelled) await expect(creating).resolves.toBeNull();
    else await expect(creating).rejects.toBe(failure);
});
