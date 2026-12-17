/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {DesignerReactComponentInstance, DesignerReactComponentEffects} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {DesignerMode} from '@datavisool/sdk/types';
import type {BaseTableComponentProps, BaseTableComponentRef, BaseTableComponentStyle, ITableBodyStyle} from './BaseTableComponent.tsx';

interface TableCarouselRuntime {
    enabled: boolean;
    rowStep: number;
    durationMs: number;
    pauseMs: number;
    dataLength: number;
}

const toBoolean = (value: unknown) => value === true || value === 'true' || value === 1 || value === '1';

const normalizeNumber = (value: unknown, fallback: number) => {
    const numberValue = Number(value);
    return Number.isFinite(numberValue) ? numberValue : fallback;
};

const getTableDataLength = (config?: BaseTableComponentProps | null) => {
    const data = config?.style?.data;
    return Array.isArray(data) ? data.length : 0;
};

const normalizeBaseTableStyle = (style?: BaseTableComponentStyle | null): BaseTableComponentStyle => {
    const body = {...(style?.body ?? {})};
    const normalizedBody: ITableBodyStyle = {
        ...body,
        enableCarousel: toBoolean(body.enableCarousel ?? false),
        carouselSpeed: normalizeNumber(body.carouselSpeed, 3),
        carouselPauseSeconds: normalizeNumber(body.carouselPauseSeconds, 0.08),
    };
    return {
        ...(style ?? {}),
        body: normalizedBody,
    };
};

export function normalizeTableConfig(config: BaseTableComponentProps): BaseTableComponentProps {
    const style = normalizeBaseTableStyle(config.style);
    // 表体和轮播都读取 style.data。空数组也是有效数据，只有缺少行数据的旧配置才沿用样式中的行。
    const rows = config.data?.value;
    if (Array.isArray(rows)) style.data = rows;
    return {...config, style};
}

export function createTableCarousel(
    instance: DesignerReactComponentInstance<BaseTableComponentProps, BaseTableComponentRef>,
): DesignerReactComponentEffects {
    let isVisible = true;
    let carouselTimer: number | null = null;
    let carouselFrameTimer: number | null = null;

    function clearCarouselTimers() {
        if (carouselTimer != null) {
            clearTimeout(carouselTimer);
            carouselTimer = null;
        }
        if (carouselFrameTimer != null) {
            cancelAnimationFrame(carouselFrameTimer);
            carouselFrameTimer = null;
        }
    }

    function stopCarousel(resetView = true) {
        clearCarouselTimers();
        if (resetView)
            instance.view?.resetCarouselRows?.(getTableDataLength(instance.config));
    }

    function getCarouselRuntime(): TableCarouselRuntime {
        const style = normalizeBaseTableStyle(instance.config?.style);
        const body = style.body ?? {};
        const metrics = instance.view?.getCarouselMetrics?.();
        const dataLength = metrics?.dataLength ?? (Array.isArray(style.data) ? style.data.length : 0);
        const rowStep = metrics?.rowStep ?? 0;
        const speed = Number(body.carouselSpeed ?? 3);
        const durationMs = speed > 0 ? Math.max(120, Math.round(1000 / speed)) : 0;
        const pauseSeconds = Number(body.carouselPauseSeconds ?? 0.08);
        const pauseMs = Math.max(0, Math.round((Number.isFinite(pauseSeconds) ? pauseSeconds : 0) * 1000));
        const enabled = instance.mode !== DesignerMode.EDIT
            && isVisible
            && Boolean(body.enableCarousel)
            && dataLength > 1
            && rowStep > 0
            && durationMs > 0;
        return {enabled, rowStep, durationMs, pauseMs, dataLength};
    }

    function refreshCarouselRuntime() {
        if (!instance.view)
            return;
        stopCarousel(true);
        carouselFrameTimer = window.requestAnimationFrame(() => {
            carouselFrameTimer = null;
            const runtime = getCarouselRuntime();
            if (!runtime.enabled)
                return;
            runCarouselCycle(runtime);
        });
    }

    function runCarouselCycle(runtime: TableCarouselRuntime) {
        if (!runtime.enabled || !instance.view) {
            stopCarousel(true);
            return;
        }
        if (carouselTimer != null) {
            clearTimeout(carouselTimer);
            carouselTimer = null;
        }
        instance.view?.setCarouselState?.({
            offset: -runtime.rowStep,
            transitionMs: runtime.durationMs,
        });
        carouselTimer = window.setTimeout(() => {
            carouselTimer = null;
            const nextRuntime = getCarouselRuntime();
            if (!nextRuntime.enabled || !instance.view) {
                stopCarousel(true);
                return;
            }
            instance.view?.advanceCarouselRows?.(1);
            carouselFrameTimer = window.requestAnimationFrame(() => {
                carouselFrameTimer = null;
                const currentRuntime = getCarouselRuntime();
                if (!currentRuntime.enabled || !instance.view) {
                    stopCarousel(true);
                    return;
                }
                runCarouselCycle(currentRuntime);
            });
        }, runtime.durationMs + runtime.pauseMs);
    }

    return {
        mounted: refreshCarouselRuntime,
        rendered: refreshCarouselRuntime,
        visibilityChanged(visible) {
            isVisible = visible;
            if (visible) refreshCarouselRuntime();
            else stopCarousel(true);
        },
        dispose: () => stopCarousel(false),
    };
}
