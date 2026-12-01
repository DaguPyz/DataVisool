/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {action, makeObservable, observable} from "mobx";
import AbstractManager from "./core/AbstractManager.ts";
import {IGlobalVariable, IGlobalVariableManager} from "@datavisool/sdk/types";
import GlobalVariable from "../left/global-variable/GlobalVariable.ts";
import type {DesignerVariableWriteResult} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import type {DesignerSceneModel} from '@datavisool/sdk/plugin/contracts/designerModel';
import {applyVariableDefinition} from '@/shared/designer/variableDefinitions.ts';
import {cloneDeep, isEqual} from 'lodash';

class GlobalVariableManager extends AbstractManager<IGlobalVariableManager> {

    constructor(private readonly readModel?: () => DesignerSceneModel | undefined) {
        super();
        makeObservable(this, {
            globalVariableInstance: observable,
            saveGlobalVariable: action,
            copyGlobalVariable: action,
            deleteGlobalVariable: action,
            init: action,
            updateComponentBindings: action,
        });
    }

    globalVariableInstance: Record<string, GlobalVariable> = {};

    saveGlobalVariable = (data: IGlobalVariable): DesignerVariableWriteResult => {
        const model = this.readModel?.();
        const change = model ? model.saveVariable(data) : applyVariableDefinition(data, this.readRuntimeDefinitions());
        if (change.result !== 'saved') return change.result;
        const definition = change.variable;
        const existing = this.globalVariableInstance[definition.id];
        if (existing) existing.update(definition);
        else this.globalVariableInstance[definition.id] = this.createRuntimeVariable(definition);
        return 'saved';
    };

    copyGlobalVariable = (id: string): DesignerVariableWriteResult => {
        const variable = this.readVariableDefinition(id);
        if (!variable?.key) return 'missing-variable';
        return this.saveGlobalVariable({
            key: variable.key + '-副本',
            value: variable.value,
            reRender: variable.reRender,
            triggerSource: variable.triggerSource,
        });
    };

    deleteGlobalVariable = (id: string): boolean => {
        const variable = this.globalVariableInstance[id];
        if (!variable) return false;
        variable.stop();
        this.readModel?.()?.removeVariable(id);
        delete this.globalVariableInstance[id];
        return true;
    };

    private createRuntimeVariable(item: IGlobalVariable): GlobalVariable {
        const {id, key, value, bindTarget, reRender = false, triggerSource} = cloneDeep(item);
        return new GlobalVariable(id!, key!, value, reRender, bindTarget, triggerSource);
    }

    public init = (data: IGlobalVariableManager): void => {
        if (!data?.globalVariables) return;
        const model = this.readModel?.();
        const definitions = model?.loadVariables(data) ?? data;
        Object.values(definitions.globalVariables).forEach(item => {
            this.globalVariableInstance[item.id!] = this.createRuntimeVariable(item);
        });
    };

    private readRuntimeDefinitions(): Record<string, IGlobalVariable> {
        return Object.fromEntries(Object.values(this.globalVariableInstance).map(variable =>
            [variable.id, variable.getGlobalVariable()]));
    }

    public readVariableDefinition(id: string): IGlobalVariable | undefined {
        const model = this.readModel?.();
        return model ? model.readVariable(id) : this.globalVariableInstance[id]?.getGlobalVariable();
    }

    public getData = (): IGlobalVariableManager => {
        const model = this.readModel?.();
        return model ? model.read('variables') ?? {globalVariables: {}} : {globalVariables: this.readRuntimeDefinitions()};
    };

    public updateComponentBindings(componentIds: readonly string[], boundVariables: ReadonlySet<string> = new Set()): void {
        const components = new Set(componentIds);
        if (!components.size) return;
        const bindings: Record<string, string[]> = {};
        for (const variable of Object.values(this.globalVariableInstance)) {
            const targets = variable.bindTarget.filter(id => !components.has(id));
            if (boundVariables.has(variable.id)) targets.push(...components);
            if (isEqual(variable.bindTarget, targets)) continue;
            variable.bindTarget = targets;
            bindings[variable.id] = targets;
        }
        if (Object.keys(bindings).length) this.readModel?.()?.setVariableBindings(bindings);
    }

    public pauseRuntimeEffects = (): void => {
        Object.values(this.globalVariableInstance).forEach(variable => variable.pauseRuntimeEffects());
    }

    public resumeRuntimeEffects = (): void => {
        Object.values(this.globalVariableInstance).forEach(variable => variable.resumeRuntimeEffects());
    }

    public destroy = (): void => {
        Object.values(this.globalVariableInstance).forEach((item) => item.stop());
        this.globalVariableInstance = {};
    }
}

export default GlobalVariableManager;
