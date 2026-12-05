/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {IShape} from '@antv/g-base';
import {Liquid} from '@antv/g2plot';
import {createStandardG2PlotView} from '@/shared/components/g2plot/createG2PlotView.tsx';

export const CanvasView = createStandardG2PlotView(Liquid, {
    afterChangeData(plot, config) {
        if (config?.style?.animation === false)
            return;
        const waves = plot.chart.getCanvas().findAll(
            element => element.get('name') === 'waterwave-path'
        ) as IShape[];
        const waveLength = config?.style?.wave?.length ?? 192;
        waves.forEach((wave, index) => {
            const factor = waves.length <= 1 ? 1 : index / (waves.length - 1);
            const currentMatrix = wave.getMatrix();
            const targetMatrix = currentMatrix?.length === 9
                ? [...currentMatrix]
                : [1, 0, 0, 0, 1, 0, 0, 0, 1];
            const currentX = targetMatrix[6] ?? 0;
            targetMatrix[6] = waveLength > 0
                ? ((currentX % waveLength) + waveLength) % waveLength
                : currentX;
            wave.setMatrix(targetMatrix);
            const nextMatrix = [...targetMatrix];
            nextMatrix[6] += waveLength;
            wave.animate(
                {matrix: nextMatrix},
                {duration: 2500 + 2500 * factor, repeat: true}
            );
        });
    },
});
