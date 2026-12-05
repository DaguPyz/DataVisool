/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {Area, type AreaOptions} from '@antv/g2plot';
import type {ComponentBaseProps} from '@datavisool/sdk/types';
import {forwardRef, useCallback, useImperativeHandle, useLayoutEffect, useRef} from 'react';
import type {WritableAreaOptions} from '@/shared/components/g2plot/types';
import {createDesignerReactView} from '@/shared/designer/createDesignerReactView.tsx';

export interface AntdBaseAreaProps extends ComponentBaseProps {
    style?: WritableAreaOptions;
}

type AreaEventHandlers = Partial<Record<string, (payload?: unknown) => void>>;

export interface AreaViewHandle {
    updateConfig(config: AntdBaseAreaProps): void;
    changeData(data: AreaOptions['data']): void;
    changeVisible(visible: boolean): void;
    setEventHandler(handlers: AreaEventHandlers): void;
    destroy(): void;
}

const View = forwardRef<AreaViewHandle, {readConfig(): Readonly<AntdBaseAreaProps> | null}>(
    function AreaView({readConfig}, ref) {
        const container = useRef<HTMLDivElement>(null);
        const plot = useRef<Area | null>(null);
        const events = useRef<AreaEventHandlers>({});

        const destroy = useCallback(() => {
            const chart = plot.current;
            plot.current = null;
            try {
                chart?.destroy();
            } finally {
                container.current?.replaceChildren();
            }
        }, []);

        const show = useCallback(() => {
            const config = readConfig();
            if (!container.current || !config || plot.current) return;

            const chart = new Area(container.current, (config.style ?? {}) as AreaOptions);
            plot.current = chart;
            chart.on('plot:click', () => events.current.globalClick?.());
            chart.on('element:click', (event?: {data?: {data?: unknown}}) => {
                events.current.elementClick?.({selectedData: event?.data?.data, ...readConfig()});
            });
            chart.on('legend-item:click', () => events.current.legendClick?.());
            chart.on('legend-item-name:click', () => events.current.elementNameClick?.());
            chart.on('axis-label:click', () => events.current.axisLabelClick?.());
            try {
                chart.render();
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
                plot.current?.update(config.style ?? {});
            },
            changeData(data) {
                plot.current?.changeData(data);
            },
            changeVisible(visible) {
                if (visible) show();
                else destroy();
            },
            setEventHandler(handlers) {
                events.current = handlers;
            },
            destroy,
        }), [destroy, show]);

        return <div ref={container} style={{width: '100%', height: '100%'}}/>;
    },
);

export const CanvasView = createDesignerReactView(View);
