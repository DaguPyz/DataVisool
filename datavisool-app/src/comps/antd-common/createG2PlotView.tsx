/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plot} from '@antv/g2plot';
import type {ComponentBaseProps} from '@datavisool/sdk/types';
import {forwardRef, useCallback, useImperativeHandle, useLayoutEffect, useRef} from 'react';
import {createDesignerReactView} from '@/shared/designer/createDesignerReactView.tsx';

type ChartEvents = Partial<Record<string, (payload?: unknown) => void>>;

export interface G2PlotViewHandle {
    updateConfig(config: ComponentBaseProps): void;
    changeData(data: unknown): void;
    changeVisible(visible: boolean): void;
    setEventHandler(handlers: ChartEvents): void;
    destroy(): void;
}

interface G2PlotViewOptions<P extends Plot<any>> {
    readonly elementEvent?: 'element:click' | 'dblclick';
    readonly afterChangeData?: (plot: P, config: Readonly<ComponentBaseProps> | null) => void;
    readonly rendersItself?: boolean;
    readonly recreateOnUpdate?: boolean;
}

export function createG2PlotView<P extends Plot<any>>(
    createPlot: (container: HTMLElement, config: Readonly<ComponentBaseProps>) => P | undefined,
    {elementEvent = 'element:click', afterChangeData, rendersItself, recreateOnUpdate}: G2PlotViewOptions<P> = {},
) {
    const View = forwardRef<G2PlotViewHandle, {readConfig(): Readonly<ComponentBaseProps> | null}>(
        function G2PlotView({readConfig}, ref) {
            const container = useRef<HTMLDivElement>(null);
            // Custom renderers may draw without returning a plot. Null marks a view waiting to mount.
            const plot = useRef<P | null | undefined>(null);
            const events = useRef<ChartEvents>({});
            const visible = useRef(true);

            const destroy = useCallback(() => {
                const chart = plot.current;
                plot.current = null;
                try {
                    chart?.destroy?.();
                } catch (error) {
                    console.error('G2Plot view cleanup failed', error);
                } finally {
                    container.current?.replaceChildren();
                }
            }, []);

            const show = useCallback(() => {
                const config = readConfig();
                if (!container.current || !config || plot.current !== null) return;
                try {
                    const chart = createPlot(container.current, config);
                    plot.current = chart;
                    chart?.on?.('plot:click', () => events.current.globalClick?.());
                    chart?.on?.(elementEvent, (event?: {data?: {data?: unknown}}) => {
                        events.current.elementClick?.({selectedData: event?.data?.data, ...readConfig()});
                    });
                    chart?.on?.('legend-item:click', () => events.current.legendClick?.());
                    chart?.on?.('legend-item-name:click', () => events.current.elementNameClick?.());
                    chart?.on?.('axis-label:click', () => events.current.axisLabelClick?.());
                    if (!rendersItself) chart?.render();
                } catch (error) {
                    destroy();
                    throw error;
                }
            }, [destroy, readConfig]);

            useLayoutEffect(() => {
                show();
                return destroy;
            }, [destroy, show]);

            useImperativeHandle(ref, () => ({
                updateConfig(config) {
                    if (recreateOnUpdate && visible.current) {
                        destroy();
                        show();
                    } else {
                        plot.current?.update(config.style ?? {});
                    }
                },
                changeData(data) {
                    const chart = plot.current;
                    if (!chart) return;
                    chart.changeData(data);
                    afterChangeData?.(chart, readConfig());
                },
                changeVisible(value) {
                    visible.current = value;
                    if (value) show();
                    else destroy();
                },
                setEventHandler(handlers) {
                    events.current = handlers;
                },
                destroy,
            }), [destroy, readConfig, show]);

            return <div ref={container} style={{width: '100%', height: '100%'}}/>;
        },
    );
    return createDesignerReactView(View);
}

export function createStandardG2PlotView<P extends Plot<any>>(
    Chart: new (container: HTMLElement, options: any) => P,
    options?: Pick<G2PlotViewOptions<P>, 'elementEvent' | 'afterChangeData'>,
) {
    return createG2PlotView((container, config) => new Chart(container, config.style ?? {}), options);
}
