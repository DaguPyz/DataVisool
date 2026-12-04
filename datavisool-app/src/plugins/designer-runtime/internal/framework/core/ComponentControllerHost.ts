/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {DesignerController, ComponentDataUpdater, DesignerControllerHost, HostDataUpdaterOptions} from '@datavisool/sdk/core';
import type {ComponentBaseProps, DesignerMode} from '@datavisool/sdk/types';
import ComponentUtil from '@/util/ComponentUtil';
import type DesignerManager from '../../designer/manager/DesignerManager.ts';
import RuntimeDataUpdater from './tools/ComponentDataUpdater.ts';

type CreateUpdater = (success: (data?: any) => void, fail: () => void) => ComponentDataUpdater | null;

export interface RuntimeDataAdapter {
    createUpdater: CreateUpdater;
    isLayerHidden?(id: string): boolean;
}

/** Owns data subscriptions and the error message for one mounted controller. */
export class ComponentControllerHost implements DesignerControllerHost {
    private readonly updaters = new Set<ComponentDataUpdater>();
    private loadVersion = 0;
    private errorMessage: HTMLElement | null = null;
    private disposed = false;

    constructor(
        private readonly controller: DesignerController,
        private adapter?: RuntimeDataAdapter,
        private readonly createDefaultUpdater?: CreateUpdater,
        readonly mode?: DesignerMode,
        private readonly releaseView = () => ComponentUtil.release(controller.container),
    ) {}

    setDataAdapter(adapter?: RuntimeDataAdapter): void {
        if (!this.disposed) this.adapter = adapter;
    }

    createDataUpdater(success: (data?: any) => void, fail: () => void, options?: HostDataUpdaterOptions): ComponentDataUpdater | null {
        if (this.disposed) return null;
        const signal = options?.signal;
        let disposed = false;
        const isActive = () => !disposed && !this.disposed && !signal?.aborted;
        const updater = this.adapter?.createUpdater(
            data => { if (isActive()) success(data); },
            () => { if (isActive()) fail(); },
        );
        if (!updater) return null;
        const dispose = () => {
            if (disposed) return;
            disposed = true;
            signal?.removeEventListener('abort', dispose);
            this.updaters.delete(wrapped);
            const errors: unknown[] = [];
            try { updater.destroy(); } catch (error) { errors.push(error); }
            try { options?.onDispose?.(); } catch (error) { errors.push(error); }
            if (errors.length) throw new AggregateError(errors, 'Failed to dispose a host data updater.');
        };
        const wrapped: ComponentDataUpdater = {
            run(config, singleTrigger) {
                if (isActive()) updater.run(config, singleTrigger);
            },
            pauseRuntimeEffects() {
                if (isActive()) updater.pauseRuntimeEffects?.();
            },
            resumeRuntimeEffects() {
                if (isActive()) updater.resumeRuntimeEffects?.();
            },
            destroy: dispose,
        };
        this.updaters.add(wrapped);
        if (!isActive()) {
            dispose();
            return null;
        }
        signal?.addEventListener('abort', dispose, {once: true});
        return wrapped;
    }

    loadComponentData(setRequestState: (success: boolean) => void): void {
        const {controller} = this;
        const container = controller.container;
        const loadVersion = ++this.loadVersion;
        const isCurrent = () => !this.disposed && loadVersion === this.loadVersion && controller.container === container;
        const reportFailure = () => {
            if (!isCurrent() || !container) return;
            setRequestState(false);
            const layerId = (controller.config as ComponentBaseProps | null)?.base?.id;
            if (!this.errorMessage && !(layerId && this.adapter?.isLayerHidden?.(layerId))) {
                this.errorMessage = document.createElement('div');
                this.errorMessage.className = 'view-error-message';
                this.errorMessage.innerText = '数据加载失败...';
                container.appendChild(this.errorMessage);
            }
        };
        const previous = controller.componentDataUpdater;
        controller.componentDataUpdater = null;
        try {
            previous?.destroy();
            if (!isCurrent() || !container || !controller.config) return;
            const createUpdater = this.createDefaultUpdater ?? controller.createHostDataUpdater.bind(controller);
            const updater = createUpdater(data => {
                if (!isCurrent()) return;
                setRequestState(true);
                this.errorMessage?.remove();
                this.errorMessage = null;
                controller.changeData(data);
            }, reportFailure);
            if (!isCurrent()) {
                updater?.destroy();
                return;
            }
            if (!updater) {
                reportFailure();
                return;
            }
            controller.componentDataUpdater = updater;
            updater.run((controller.config as ComponentBaseProps).data!);
        } catch (error) {
            console.error('加载组件数据失败', error);
            if (!isCurrent()) return;
            const updater = controller.componentDataUpdater;
            controller.componentDataUpdater = null;
            try { updater?.destroy(); } catch (cleanupError) { console.error('清理组件数据失败', cleanupError); }
            reportFailure();
        }
    }

    dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.adapter = undefined;
        const errors: unknown[] = [];
        try { this.releaseView(); } catch (error) { errors.push(error); }
        try { this.errorMessage?.remove(); } catch (error) { errors.push(error); }
        this.errorMessage = null;
        for (const updater of [...this.updaters]) {
            try { updater.destroy(); } catch (error) { errors.push(error); }
        }
        this.updaters.clear();
        if (errors.length) throw new AggregateError(errors, 'Failed to dispose the component host.');
    }
}

export function bindComponentControllerHost(controller: DesignerController, manager: DesignerManager, exposeLegacyManager: boolean): void {
    const adapter: RuntimeDataAdapter = {
        createUpdater: (success, fail) => new RuntimeDataUpdater(success, fail, manager.variableOwner ?? manager),
        isLayerHidden: id => Boolean(manager.layerManager.layerConfigs[id]?.hide),
    };
    const legacy = controller as DesignerController & {
        setRuntimeDataAdapter?: (adapter: RuntimeDataAdapter) => void;
        designerManager?: DesignerManager;
    };
    if (typeof legacy.setRuntimeDataAdapter === 'function') {
        legacy.setRuntimeDataAdapter(adapter);
        if (exposeLegacyManager) legacy.designerManager = manager;
    } else if (typeof controller.bindHost === 'function') {
        const releaseView = 'startViewEffects' in controller && controller.container
            ? ComponentUtil.captureRelease(controller.container)
            : undefined;
        controller.bindHost(new ComponentControllerHost(controller, adapter, undefined, manager.mode, releaseView));
    }
}
