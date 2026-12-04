/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ComponentBaseProps} from '@datavisool/sdk/types';
import * as echarts from 'echarts';
import type {EChartsType} from 'echarts';
import {debounce} from 'lodash';
import {forwardRef, useCallback, useImperativeHandle, useLayoutEffect, useRef} from 'react';
import {createDesignerReactView} from '@/shared/designer/createDesignerReactView.tsx';
import {SafeEvalUtil} from '@/util/SafeEvalUtil.ts';

export interface EChartsProps extends ComponentBaseProps {
    style?: {
        customCode?: string;
        customDataUpdateCode?: string;
    };
}

export interface EChartsViewHandle {
    updateConfig(config: EChartsProps): void;
    changeData(data: unknown): void;
    changeVisible(visible: boolean): void;
    destroy(): void;
}

const View = forwardRef<EChartsViewHandle, {readConfig(): Readonly<EChartsProps> | null}>(
    function EChartsView({readConfig}, ref) {
        const container = useRef<HTMLDivElement>(null);
        const chart = useRef<EChartsType | null>(null);
        const visible = useRef(true);
        const stopResize = useRef<(() => void) | null>(null);

        const disposeChart = useCallback(() => {
            const element = container.current;
            const instance = chart.current ?? (element && echarts.getInstanceByDom(element));
            chart.current = null;
            try {
                instance?.dispose();
            } catch (error) {
                console.error('ECharts view cleanup failed', error);
            } finally {
                element?.replaceChildren();
            }
        }, []);

        const draw = useCallback(() => {
            const element = container.current;
            const config = readConfig();
            const code = config?.style?.customCode;
            if (!element || !code) return;
            const render = SafeEvalUtil.run(code);
            if (typeof render !== 'function') return;
            try {
                chart.current = render(element, echarts, config.data?.value) ?? echarts.getInstanceByDom(element) ?? null;
            } catch (error) {
                disposeChart();
                throw error;
            }
        }, [disposeChart, readConfig]);

        const destroy = useCallback(() => {
            stopResize.current?.();
            stopResize.current = null;
            disposeChart();
        }, [disposeChart]);

        useLayoutEffect(() => {
            const element = container.current;
            if (!element) return;
            draw();
            const resize = debounce(() => chart.current?.resize(), 100);
            const observer = new ResizeObserver(resize);
            observer.observe(element);
            stopResize.current = () => {
                observer.disconnect();
                resize.cancel();
            };
            return destroy;
        }, [destroy, draw]);

        useImperativeHandle(ref, () => ({
            updateConfig() {
                if (!visible.current) return;
                disposeChart();
                draw();
            },
            changeData(data) {
                const instance = chart.current;
                const code = readConfig()?.style?.customDataUpdateCode;
                if (!instance || !code) return;
                const update = SafeEvalUtil.run(code);
                if (typeof update === 'function') update(instance, data);
            },
            changeVisible(value) {
                if (visible.current === value) return;
                visible.current = value;
                if (value) draw();
                else disposeChart();
            },
            destroy,
        }), [destroy, disposeChart, draw, readConfig]);

        return <div ref={container} style={{width: '100%', height: '100%'}}/>;
    },
);

export const CanvasView = createDesignerReactView(View);
