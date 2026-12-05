/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import * as G2Plot from '@antv/g2plot';
import type {ComponentBaseProps} from '@datavisool/sdk/types';
import {createG2PlotView} from '@/shared/components/g2plot/createG2PlotView.tsx';
import {SafeEvalUtil} from '@/util/SafeEvalUtil.ts';

export interface G2PlotCustomProps extends ComponentBaseProps {
    style?: {customCode: string};
}

export const CanvasView = createG2PlotView((container, config) => {
    const customCode = config.style?.customCode;
    const render = customCode && SafeEvalUtil.run(customCode);
    if (typeof render === 'function') return render(container, G2Plot, config.data?.value);
}, {rendersItself: true, recreateOnUpdate: true});
