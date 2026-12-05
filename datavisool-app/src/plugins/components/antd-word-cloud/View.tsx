/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {WordCloud} from '@antv/g2plot';
import {createStandardG2PlotView} from '@/shared/components/g2plot/createG2PlotView.tsx';

export const CanvasView = createStandardG2PlotView(WordCloud, {elementEvent: 'dblclick'});
