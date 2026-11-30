/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type {ILoopContainerStyle, LoopContainerInstance} from "./LoopContainer.tsx";
import AbstractDesignerController from "@/framework/core/AbstractDesignerController";
import {ComponentInfoType} from "@datavisool/sdk/types";
import {DesignerMode, IDesignerManager} from "@datavisool/sdk/types";
import type {DesignerComponentCanvasHost, DesignerRepeatedCanvas} from "@datavisool/sdk/plugin/contracts/designerLayerRenderers";
import {IFilterConfigType} from "@datavisool/sdk/types";
import type {BPExecutor} from "@datavisool/sdk/core";
import {DataConfigType} from "@datavisool/sdk/types";
import type {UpdateOptions} from "@datavisool/sdk/types";
import {cloneDeep} from "lodash";
import {ObjectUtil} from "@datavisool/sdk";
import ComponentUtil from "@/util/ComponentUtil.ts";

type CarouselDirection = 'row' | 'column';

interface CarouselRuntime {
    enabled: boolean;
    direction: CarouselDirection;
    step: number;
    durationMs: number;
    pauseMs: number;
    dataLength: number;
}

export interface LoopContainerProps {
    base: ComponentInfoType;
    filter?: IFilterConfigType;
    style?: ILoopContainerStyle;
    data?: DataConfigType;
    managerData?: IDesignerManager;
}

const resolveLoopContainerGaps = (style?: ILoopContainerStyle | null) => {
    const horizontalGap = Number(style?.horizontalGap ?? 0) || 0;
    const verticalGap = Number(style?.verticalGap ?? 0) || 0;
    return {horizontalGap, verticalGap};
};

const normalizeLoopContainerStyle = (style?: ILoopContainerStyle | null): ILoopContainerStyle => {
    const {horizontalGap, verticalGap} = resolveLoopContainerGaps(style);
    const normalizedStyle = {
        ...(style ?? {}),
        horizontalGap,
        verticalGap,
    } as ILoopContainerStyle;
    return normalizedStyle;
};

export default class LoopContainerController extends AbstractDesignerController<LoopContainerInstance, LoopContainerProps> {

    private canvasHost?: DesignerComponentCanvasHost;
    private canvas?: DesignerRepeatedCanvas;
    //循环容器是否已经完整初始化完毕（此属性帮助循环容器在首次渲染时正确的获取初始化配置）
    private initialized = false;
    private viewReleasedForNestedEditing = false;
    //当前循环容器是否可见
    private isVisible = true;
    //轮播控制定时器
    private carouselTimer: number | null = null;
    private carouselFrameTimer: number | null = null;
    //数据同步延迟定时器
    private dataSyncTimer: number | null = null;
    private dataSyncVersion = 0;
    private editSampleData?: unknown;
    private hasEditSampleData = false;

    bindCanvas(host: DesignerComponentCanvasHost): void {
        this.canvasHost = host;
    }

    private clearCarouselTimers() {
        if (this.carouselTimer != null) {
            clearTimeout(this.carouselTimer);
            this.carouselTimer = null;
        }
        if (this.carouselFrameTimer != null) {
            cancelAnimationFrame(this.carouselFrameTimer);
            this.carouselFrameTimer = null;
        }
    }

    private stopCarousel(resetView = true) {
        this.clearCarouselTimers();
        if (resetView)
            this.instance?.resetCarouselSlots?.(this.config?.data?.value?.length ?? 0);
    }

    private getCarouselRuntime(): CarouselRuntime {
        const style = normalizeLoopContainerStyle(this.config?.style);
        const data = this.config?.data?.value;
        const dataLength = Array.isArray(data) ? data.length : 0;
        const direction = (style.carouselDirection ?? style.flexDirection ?? 'column') as CarouselDirection;
        const {horizontalGap, verticalGap} = resolveLoopContainerGaps(style);
        const {width = 0, height = 0} = this.canvas?.readSize() ?? {};
        const step = direction === 'row' ? width + horizontalGap : height + verticalGap;
        const speed = Number(style.carouselSpeed ?? 3);
        const durationMs = speed > 0 ? Math.max(120, Math.round(1000 / speed)) : 0;
        const pauseSeconds = Number(style.carouselPauseSeconds ?? 0.08);
        const pauseMs = Math.max(0, Math.round((Number.isFinite(pauseSeconds) ? pauseSeconds : 0) * 1000));
        const enabled = Boolean(this.canvas?.isEffectActive())
            && this.canvasHost?.mode !== DesignerMode.EDIT
            && this.isVisible
            && Boolean(style.enableCarousel)
            && dataLength > 1
            && step > 0
            && durationMs > 0;
        return {enabled, direction, step, durationMs, pauseMs, dataLength};
    }

    private async syncControllersWithData(data: unknown[], syncVersion: number) {
        const canvas = this.canvas;
        if (!canvas || data.length === 0) return true;
        const isCurrent = () => syncVersion === this.dataSyncVersion && this.initialized && canvas.isEffectActive();
        let complete = true;
        for (let index = 0; index < data.length; index++) {
            if (!isCurrent()) return false;
            if (!await canvas.updateItemData(index, data[index], isCurrent)) complete = false;
        }
        return complete;
    }

    private refreshCarouselRuntime() {
        if (!this.initialized || !this.instance)
            return;
        const runtime = this.getCarouselRuntime();
        this.stopCarousel(false);
        this.instance.resetCarouselState?.();
        if (!runtime.enabled)
            return;
        this.runCarouselCycle(runtime);
    }

    private runCarouselCycle(runtime: CarouselRuntime) {
        if (!runtime.enabled || !this.instance) {
            this.stopCarousel(true);
            return;
        }
        if (this.carouselTimer != null) {
            clearTimeout(this.carouselTimer);
            this.carouselTimer = null;
        }
        this.instance?.setCarouselState?.({
            direction: runtime.direction,
            offset: -runtime.step,
            transitionMs: runtime.durationMs,
        });
        this.carouselTimer = window.setTimeout(() => {
            this.carouselTimer = null;
            if (!this.getCarouselRuntime().enabled || !this.instance) {
                this.stopCarousel(true);
                return;
            }
            const data = this.config?.data?.value;
            if (!Array.isArray(data) || data.length <= 1) {
                this.stopCarousel(true);
                return;
            }
            this.instance?.advanceCarouselSlots?.(1);
            this.carouselFrameTimer = window.requestAnimationFrame(() => {
                this.carouselFrameTimer = null;
                if (!this.getCarouselRuntime().enabled || !this.instance) {
                    this.stopCarousel(true);
                    return;
                }
                this.runCarouselCycle(this.getCarouselRuntime());
            });
        }, runtime.durationMs + runtime.pauseMs);
    }

    async create(container: HTMLElement, config: LoopContainerProps, bpExecutor: BPExecutor, index?: number): Promise<void> {
        const normalizedConfig = {
            ...config,
            style: normalizeLoopContainerStyle(config?.style),
        };
        await super.create(container, normalizedConfig, bpExecutor, index);
        if (!normalizedConfig.managerData)
            return;
        const {default: LoopContainer} = await import('./LoopContainer.tsx');
        if (this.container !== container) return;
        const host = this.canvasHost;
        if (!host) throw new Error('循环容器缺少子画布宿主');
        this.canvas = host.createRepeatedCanvas(normalizedConfig.managerData, normalizedConfig.base);
        this.instance = await ComponentUtil.createAndRender<LoopContainerInstance>(container, LoopContainer, {...normalizedConfig, canvas: this.canvas});
        if (!this.instance || this.container !== container) return;
        this.registerEvent();
        this.initialized = true;
        if (this.config?.data?.value)
            this.changeData(this.config?.data?.value)
        if (host.mode !== DesignerMode.EDIT)
            bpExecutor.triggerComponentEvent(normalizedConfig.base.id, "loaded", normalizedConfig, index);
    }

    public getConfig(): LoopContainerProps | null {
        if (this.config?.style)
            this.config.style = normalizeLoopContainerStyle(this.config.style);
        if (this.initialized || this.viewReleasedForNestedEditing)
            this.config!.managerData = this.canvas?.snapshot();
        return this.config;
    }

    update(config: LoopContainerProps, upOp?: UpdateOptions | undefined): void {
        this.config = ObjectUtil.merge(this.config, config);
        if (this.config?.style)
            this.config.style = normalizeLoopContainerStyle(this.config.style);
        upOp = upOp || {reRender: true};
        if (upOp.reRender) {
            //更新组件数据
            this.instance?.updateConfig(this.config!);
            this.refreshCarouselRuntime();
        }
    }

    public setVisible(visible: boolean) {
        this.isVisible = visible;
        this.instance?.updateVisible(visible);
        if (!visible)
            this.stopCarousel(true);
        else
            this.refreshCarouselRuntime();
    }

    private getEditSampleData() {
        const data = this.config?.data?.value;
        if (!Array.isArray(data) || data.length === 0)
            return undefined;
        return cloneDeep(data[0]);
    }

    public seedEditSampleData() {
        const loopContainerId = this.config?.base?.id ?? '';
        if (!loopContainerId)
            return false;
        const sampleData = this.getEditSampleData();
        this.editSampleData = cloneDeep(sampleData);
        this.hasEditSampleData = sampleData !== undefined;
        return sampleData !== undefined;
    }

    public readEditSampleData<T = unknown>(): T | undefined {
        return this.hasEditSampleData ? cloneDeep(this.editSampleData) as T : undefined;
    }

    public applyEditSampleData() {
        return this.seedEditSampleData();
    }

    changeData(data: any) {
        if (!this.canvas?.isEffectActive()) return;
        if (!Array.isArray(data)) {
            console.warn('循环容器的数据源必须是数组: ', data);
            return;
        }
        this.stopCarousel(true);
        if (this.config?.data)
            this.config.data.value = data;
        this.instance?.updateConfig(this.config!);
        this.instance?.resetCarouselSlots?.(data.length);
        if (this.dataSyncTimer != null) {
            clearTimeout(this.dataSyncTimer);
            this.dataSyncTimer = null;
        }
        const syncVersion = ++this.dataSyncVersion;
        const scheduleSync = (attempt = 0) => {
            const timerId = window.setTimeout(async () => {
                if (this.dataSyncTimer === timerId)
                    this.dataSyncTimer = null;
                if (!this.canvas?.isEffectActive())
                    return;
                const completed = await this.syncControllersWithData(data, syncVersion);
                if (syncVersion !== this.dataSyncVersion || !this.initialized)
                    return;
                if (!completed && attempt < 20) {
                    scheduleSync(attempt + 1);
                    return;
                }
                this.refreshCarouselRuntime();
            }, attempt === 0 ? 10 : 50)
            this.dataSyncTimer = timerId;
        };
        scheduleSync();

    }

    public pauseRuntimeEffects(): void {
        this.stopCarousel(false);
        this.instance?.resetCarouselState?.();
        this.dataSyncVersion += 1;
        if (this.dataSyncTimer != null) {
            clearTimeout(this.dataSyncTimer);
            this.dataSyncTimer = null;
        }
    }

    public resumeRuntimeEffects(): void {
        const data = this.config?.data?.value;
        if (!this.initialized || !Array.isArray(data)) return;
        const syncVersion = ++this.dataSyncVersion;
        this.refreshCarouselRuntime();
        void this.syncControllersWithData(data, syncVersion);
    }

    /** Release the parent canvas view while the editor navigates into this nested manager. */
    public releaseViewForNestedEditing(): void {
        if (this.viewReleasedForNestedEditing) return;
        const config = this.getConfig();
        const errors: unknown[] = [];
        try { this.stopCarousel(false); } catch (error) { errors.push(error); }
        this.dataSyncVersion += 1;
        if (this.dataSyncTimer != null) {
            clearTimeout(this.dataSyncTimer);
            this.dataSyncTimer = null;
        }
        this.initialized = false;
        this.viewReleasedForNestedEditing = true;
        try { super.destroy(); } catch (error) { errors.push(error); }
        // Keep the config and nested manager as the persistence owner until the path is left.
        this.config = config;
        if (errors.length) throw new AggregateError(errors, '释放循环容器外层视图失败。');
    }

    public destroy(): void {
        const errors: unknown[] = [];
        try { this.stopCarousel(true); } catch (error) { errors.push(error); }
        this.dataSyncVersion += 1;
        if (this.dataSyncTimer != null) {
            clearTimeout(this.dataSyncTimer);
            this.dataSyncTimer = null;
        }
        this.editSampleData = undefined;
        this.hasEditSampleData = false;
        this.initialized = false;
        try { this.canvas?.dispose(); } catch (error) { errors.push(error); }
        finally { this.canvas = undefined; }
        // The nested-edit detach already released its React root and host updaters.
        if (this.viewReleasedForNestedEditing) this.container = null;
        try { super.destroy(); } catch (error) { errors.push(error); }
        this.viewReleasedForNestedEditing = true;
        if (errors.length) throw new AggregateError(errors, 'Failed to destroy loop container resources.');
    }

    registerEvent() {
        if (this.instance) {
            const nodeId = this.config?.base?.id ?? '';
            const executor = this.bpExecutor;
            this.instance.setEventHandler({
                click: () => executor?.triggerComponentEvent(nodeId!, "click", this.config, this.index),
            })
        }
    }
}
