/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {cloneDeep} from 'lodash';
import {createElement} from 'react';
import type {DataConfigType} from '@datavisool/sdk/types';
import {dataSourcesKey, type DataSourcesService, type RegisteredDataSourceConfig} from '@datavisool/sdk/plugin/contracts/dataSources';
import type DesignerManager from '../../../designer/manager/DesignerManager.ts';
import {LocalizedText} from '@datavisool/ui/basic';
import {getContext} from '@/visloom/index.ts';

interface ActiveRun {
    readonly controller: AbortController;
    unsubscribe(): void;
    dispose?: () => void;
}

export default class ComponentDataUpdater {
    private readonly manager?: DesignerManager;
    private activeRun?: ActiveRun;
    private destroyed = false;
    private paused = false;
    private lastRun?: {config: DataConfigType; singleTrigger?: boolean};

    constructor(
        private readonly success: (data?: any) => void,
        private readonly fail: () => void,
        manager?: DesignerManager,
        private readonly sources?: DataSourcesService,
    ) {
        this.manager = manager ?? window.DATAVISOOL_ENV?.currentManager;
    }

    private stopRun(): void {
        const run = this.activeRun;
        if (!run) return;
        this.activeRun = undefined;
        run.unsubscribe();
        run.controller.abort();
        run.dispose?.();
    }

    run(config: DataConfigType, singleTrigger?: boolean): void {
        if (this.destroyed || !config) return;
        this.lastRun = {config: cloneDeep(config), singleTrigger};
        if (this.paused) return;
        this.stopRun();
        const sourceType = config.sourceType;
        if (!sourceType) return;
        const sources = this.sources ?? this.manager?.runtimeContext?.dataSources ?? getContext().get(dataSourcesKey);
        const source = sources.getSource(sourceType);
        if (!source) {
            this.fail();
            return;
        }

        const controller = new AbortController();
        const run: ActiveRun = {
            controller,
            unsubscribe: sources.subscribe(() => {
                if (this.activeRun === run && sources.getSource(sourceType) !== source) this.stopRun();
            }),
        };
        this.activeRun = run;
        const manager = this.manager;
        const readVariables = () => manager?.globalVariableManager?.globalVariableInstance;
        const valueOf = (variable?: NonNullable<ReturnType<typeof readVariables>>[string]) => {
            const data = variable?.getGlobalVariable();
            return data ? {value: data.value} : undefined;
        };
        const isActive = () => this.activeRun === run && !controller.signal.aborted
            && (!manager || manager.isRuntimeEffectActive());
        try {
            const dispose = source.start(config as RegisteredDataSourceConfig, {
                singleTrigger: Boolean(singleTrigger),
                dataAccess: manager?.projectLoading?.dataAccess,
                signal: controller.signal,
                isActive,
                readVariableById: id => valueOf(readVariables()?.[id]),
                readVariableByKey: key => valueOf(Object.values(readVariables() ?? {}).find(variable => variable.key === key)),
                reportMissingVariable: key => manager?.runtimeContext?.globalMessage?.info(
                    createElement(LocalizedText, {source: '全局变量 {key} 未定义', values: {key}}),
                ),
                publish: data => { if (isActive()) this.success(data); },
                fail: () => { if (isActive()) this.fail(); },
            });
            if (this.activeRun === run) run.dispose = dispose || undefined;
            else dispose?.();
        } catch (error) {
            if (!isActive()) return;
            this.stopRun();
            console.error(`Failed to start data source '${sourceType}'.`, error);
            this.fail();
        }
    }

    pauseRuntimeEffects(): void {
        if (this.destroyed || this.paused) return;
        this.paused = true;
        this.stopRun();
    }

    resumeRuntimeEffects(): void {
        if (this.destroyed || !this.paused) return;
        this.paused = false;
        const lastRun = this.lastRun;
        if (lastRun) this.run(cloneDeep(lastRun.config), lastRun.singleTrigger);
    }

    destroy(): void {
        this.destroyed = true;
        this.paused = true;
        this.lastRun = undefined;
        this.stopRun();
    }
}
