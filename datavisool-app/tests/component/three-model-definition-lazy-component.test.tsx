/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createRef} from 'react';
import {act, render, screen} from '@testing-library/react';
import {expect, it} from 'vitest';
import {DesignerMode} from '@datavisool/sdk/types';
import type {DesignerReactController} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {createDesignerReactView} from '@/shared/designer/createDesignerReactView.tsx';
import {builtinDefinition} from './support/builtinComponentDefinition.ts';

it('collects a plain 3D definition carrying its lazy view and legacy metadata', () => {
    const definition = builtinDefinition('3d-model');
    expect(Object.getPrototypeOf(definition)).toBe(Object.prototype);
    expect(definition.getBaseInfo().compKey).toBe('ThreeModel');
    expect(definition.getInitConfig().base.type).toBe('ThreeModel');
    expect(definition.getController).toBeUndefined();
    expect(definition.loadView).toBeTypeOf('function');
});

it('uses the same React ref after redraw and keeps separate instances per mount', async () => {
    const View = createDesignerReactView(({config}) => <span>{config.style.label}</span>);
    const first = createRef<DesignerReactController>();
    const second = createRef<DesignerReactController>();
    const common = {mode: DesignerMode.PREVIEW, eventIds: [], behavior: {}, emit: () => {}};
    const renderResult = render(<>
        <View {...common} ref={first} container={document.createElement('div')} config={{style: {label: 'first'}}}/>
        <View {...common} ref={second} container={document.createElement('div')} config={{style: {label: 'second'}}}/>
    </>);
    const original = first.current!;
    expect(original).not.toBe(second.current);
    act(() => original.update({style: {label: 'saved'}}, {reRender: false}));
    expect(original.getConfig()?.style?.label).toBe('saved');
    expect(screen.getByText('first')).toBeInTheDocument();
    act(() => original.update({style: {label: 'updated'}}));
    expect(await screen.findByText('updated')).toBeInTheDocument();
    expect(screen.getByText('second')).toBeInTheDocument();
    expect(first.current).toBe(original);
    renderResult.unmount();
    expect(original.getConfig()).toBeNull();
});
