/*
 * Copyright © 2023–2026 xiaopujun. All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */
import type {ComponentBaseProps, DataConfigType, DesignerMode, IFilterConfigType, IThemeItem} from '../types.js';
import AbstractController from './AbstractController.js';
import type BPExecutor from './BPExecutor.js';

export interface ComponentDataUpdater {
    run(config: DataConfigType, singleTrigger?: boolean): void;
    pauseRuntimeEffects?(): void;
    resumeRuntimeEffects?(): void;
    destroy(): void;
}

/** Host-only lifetime options for a component-created data updater. */
export interface HostDataUpdaterOptions {
    readonly signal?: AbortSignal;
    /** Called once when the host destroys this updater, including controller teardown. */
    readonly onDispose?: () => void;
}

export interface DesignerControllerHost {
    readonly mode?: DesignerMode;
    createDataUpdater(
        success: (data?: any) => void,
        fail: () => void,
        options?: HostDataUpdaterOptions,
    ): ComponentDataUpdater | null;
    loadComponentData(setRequestState: (success: boolean) => void): void;
    dispose(): void;
}

/** Runtime operations shared by legacy controllers and React instance handles. */
export type DesignerController = Omit<AbstractDesignerController, 'create'>;

/** Shared lifecycle. Each mounted controller receives its own host. */
export default abstract class AbstractDesignerController<I = any, C = any> extends AbstractController<I, C> {
    protected lastReqState = true;
    #componentHost?: DesignerControllerHost;
    public bpExecutor: BPExecutor | null = null;
    public componentDataUpdater: ComponentDataUpdater | null = null;
    public index?: number;

    /** Attach the application's services before creating this component. */
    public bindHost(host: DesignerControllerHost): void {
        if (this.#componentHost === host) return;
        this.#componentHost?.dispose();
        this.#componentHost = host;
    }

    protected getDesignerMode(): DesignerMode | undefined {
        return this.#componentHost?.mode;
    }

    /** Create a data updater through the active application host. */
    public createHostDataUpdater(
        success: (data?: any) => void,
        fail: () => void,
        options?: HostDataUpdaterOptions,
    ): ComponentDataUpdater | null {
        return this.#componentHost?.createDataUpdater(success, fail, options) ?? null;
    }

    public async create(container: HTMLElement, config: C, bpExecutor: BPExecutor, index?: number): Promise<void> {
        this.index = index;
        this.config = config;
        this.container = container;
        this.bpExecutor = bpExecutor;
    }

    /** Optional extension hooks for components that support data, events or themes. */
    public changeData(_data: any): void {}
    public registerEvent(): void {}
    public updateTheme(_newTheme: IThemeItem): void {}

    public loadComponentData(): void {
        if (!this.#componentHost)
            throw new Error('Component data loading requires the host runtime. Build remote components with datavisool-cli.');
        this.#componentHost.loadComponentData(success => { this.lastReqState = success; });
    }

    public pauseRuntimeEffects(): void {
        this.componentDataUpdater?.pauseRuntimeEffects?.();
    }

    public resumeRuntimeEffects(): void {
        this.componentDataUpdater?.resumeRuntimeEffects?.();
    }

    public updateFilter(filter: IFilterConfigType): void {
        if (this.config && (this.config as ComponentBaseProps).filter)
            (this.config as ComponentBaseProps).filter = filter;
        if (!this.container) return;
        this.container.style.filter = filter?.enable
            ? `blur(${filter.blur}px) brightness(${filter.brightness}) contrast(${filter.contrast}) opacity(${filter.opacity}) saturate(${filter.saturate}) hue-rotate(${filter.hueRotate}deg)`
            : 'none';
    }

    public setVisible(visible: boolean): void {
        if (this.container) this.container.style.visibility = visible ? 'visible' : 'hidden';
    }

    public override destroy(): void {
        const host = this.#componentHost;
        this.#componentHost = undefined;
        const errors: unknown[] = [];
        try { host?.dispose(); } catch (error) { errors.push(error); }
        try { this.componentDataUpdater?.destroy(); } catch (error) { errors.push(error); }
        this.componentDataUpdater = null;
        this.bpExecutor = null;
        super.destroy();
        if (errors.length) throw new AggregateError(errors, 'Failed to release component controller resources.');
    }
}
