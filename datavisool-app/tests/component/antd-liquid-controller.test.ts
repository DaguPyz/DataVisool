/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {describe, expect, it, vi} from 'vitest';
import {renderG2PlotFixture} from './support/g2PlotFixture.ts';

vi.mock('@antv/g2plot', async () => ({Liquid: (await import('./support/g2PlotFixture.ts')).G2PlotFixture}));

function createWave(matrix: number[] | null) {
    return {
        get: vi.fn((name: string) => name === 'name' ? 'waterwave-path' : undefined),
        getMatrix: vi.fn(() => matrix),
        setMatrix: vi.fn(),
        animate: vi.fn(),
    };
}

describe('liquid chart data updates through the React ref', () => {
    it('applies the first and subsequent updates immediately', async () => {
        const {controller, plot} = await renderG2PlotFixture('antd-liquid', {
            base: {id: 'liquid', type: 'AntdLiquid', name: '水球图'},
            data: {value: 0.65},
            style: {percent: 0.65},
        });

        controller.changeData(0.2);
        controller.changeData(0.8);

        expect(plot.changeData.mock.calls).toEqual([[0.2], [0.8]]);
        expect(controller.config.data.value).toBe(0.8);
        expect(controller.config.style.percent).toBe(0.8);
        expect(plot.chart.getCanvas).toHaveBeenCalledTimes(2);
    });

    it('restarts every water wave animation after updating data', async () => {
        const firstWave = createWave([1, 0, 0, 0, 1, 0, -10, 0, 1]);
        const secondWave = createWave(null);
        const {controller, plot} = await renderG2PlotFixture('antd-liquid', {
            base: {id: 'liquid', type: 'AntdLiquid', name: '水球图'},
            data: {value: 0.65},
            style: {percent: 0.65, wave: {length: 100}},
        });
        plot.chart.getCanvas.mockReturnValue({findAll: predicate => [firstWave, secondWave].filter(predicate)});

        controller.changeData(0.4);

        expect(firstWave.setMatrix).toHaveBeenCalledWith([1, 0, 0, 0, 1, 0, 90, 0, 1]);
        expect(firstWave.animate).toHaveBeenCalledWith(
            {matrix: [1, 0, 0, 0, 1, 0, 190, 0, 1]},
            {duration: 2500, repeat: true},
        );
        expect(secondWave.setMatrix).toHaveBeenCalledWith([1, 0, 0, 0, 1, 0, 0, 0, 1]);
        expect(secondWave.animate).toHaveBeenCalledWith(
            {matrix: [1, 0, 0, 0, 1, 0, 100, 0, 1]},
            {duration: 5000, repeat: true},
        );
    });

    it('does not restart waves when animation is disabled', async () => {
        const {controller, plot} = await renderG2PlotFixture('antd-liquid', {
            base: {id: 'liquid', type: 'AntdLiquid', name: '水球图'},
            data: {value: 0.65},
            style: {percent: 0.65, animation: false},
        });

        controller.changeData(0.3);

        expect(plot.changeData).toHaveBeenCalledWith(0.3);
        expect(plot.chart.getCanvas).not.toHaveBeenCalled();
    });
});
