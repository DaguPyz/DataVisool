/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {action, makeObservable, observable, runInAction, toJS} from "mobx";
import {cloneDeep, isEqual, isPlainObject} from "lodash";
import type {DesignerController} from "@datavisool/sdk/core";
import {ObjectUtil} from "@datavisool/sdk";
import AbstractManager from "./core/AbstractManager.ts";
import type {DesignerComponentConfigs, DesignerLayerLayout, DesignerSceneModel} from '@datavisool/sdk/plugin/contracts/designerModel';
import {ILayerItem, ILayerManager, IThemeItem} from "@datavisool/sdk/types";

interface ComponentControllerBinding {
    readonly layerId: string;
    readonly entityToken: object;
    readonly definition: object;
    readonly bpExecutor: object | null;
    readonly index?: number;
}

export interface LayerControllerIdentity {
    destroyed: boolean;
    binding?: ComponentControllerBinding;
}

interface LayerEntityToken {
    readonly renderGeneration: number;
    readonly token: object;
}

/**
 * 设计器核心状态管理类，记录了设计器中的核心数据。包括组件配置，组件布局。 全局设置等。
 */
class LayerManager extends AbstractManager<ILayerManager> {
    private nextRenderGeneration = 0;
    private readonly renderGenerations = new Map<string, number>();
    private readonly nestedEditingControllers = new WeakSet<object>();
    private readonly controllerIdentities = new WeakMap<object, LayerControllerIdentity>();
    private readonly bindingTokens = new WeakMap<object, object>();
    private readonly layerEntityTokens = new Map<string, LayerEntityToken>();

    constructor(private readonly readModel?: () => DesignerSceneModel | undefined) {
        super();
        makeObservable<this, 'localLayerConfigs'>(this, {
            localLayerConfigs: observable.shallow,
            controllers: observable.shallow,
            init: action,
            destroy: action,
            addItem: action,
            delItem: action,
            updateLayer: action,
            replaceLayout: action,
            flashGlobalTheme: action,
            delLayout: action,
        });
    }

    /**
     * 每个图层元素的配置数据
     */
    elemConfigs: Record<string, any> | null = {};

    /**
     * 画布上图层组件id与其实例对象的映射
     */
    controllers: Record<string, DesignerController> = {};

    private localLayerConfigs: Record<string, ILayerItem> = {};
    private localLayerHeader: string | undefined;
    private localLayerTail: string | undefined;

    get layerConfigs(): Readonly<Record<string, ILayerItem>> {
        return this.readModel?.()?.readLayerLayout().layers ?? this.localLayerConfigs;
    }

    set layerConfigs(layers: Record<string, ILayerItem>) {
        this.replaceLayout({layers, header: this.layerHeader, tail: this.layerTail});
    }

    get layerHeader(): string | undefined {
        const model = this.readModel?.();
        return model ? model.readLayerLayout().header : this.localLayerHeader;
    }

    set layerHeader(header: string | undefined) {
        this.replaceLayout({layers: this.layerConfigs, header, tail: this.layerTail});
    }

    get layerTail(): string | undefined {
        const model = this.readModel?.();
        return model ? model.readLayerLayout().tail : this.localLayerTail;
    }

    set layerTail(tail: string | undefined) {
        this.replaceLayout({layers: this.layerConfigs, header: this.layerHeader, tail});
    }

    usesEditableLayout(): boolean {
        return Boolean(this.readModel?.());
    }

    replaceLayout(layout: DesignerLayerLayout): void {
        const model = this.readModel?.();
        if (model) {
            model.replaceLayerLayout(layout);
        } else {
            this.localLayerConfigs = layout.layers;
            this.localLayerHeader = layout.header;
            this.localLayerTail = layout.tail;
        }
    }

    /**
     * 添加元素
     */
    addItem = (layer: ILayerItem) => {
        const id = String(layer.id);
        const renderGeneration = ++this.nextRenderGeneration;
        this.renderGenerations.set(id, renderGeneration);
        if (this.readModel?.()) {
            if (!isEqual(this.layerConfigs[id], layer)) this.layerConfigs = {...this.layerConfigs, [id]: layer};
        } else {
            this.localLayerConfigs[id] = layer;
        }
        this.layerEntityTokens.set(id, {renderGeneration, token: {}});
        return layer;
    };

    /** A restored layer with the same persisted ID still needs a fresh component instance. */
    getRenderKey = (id: string) => `${id}:${this.renderGenerations.get(id) ?? 0}`;

    /** Runtime-only identity for a layer entity, independent of its React render generation. */
    getRuntimeEntityToken(id: string): object | undefined {
        if (!Object.prototype.hasOwnProperty.call(this.layerConfigs, id)) {
            this.layerEntityTokens.delete(id);
            return undefined;
        }
        const renderGeneration = this.renderGenerations.get(id) ?? 0;
        const current = this.layerEntityTokens.get(id);
        if (current?.renderGeneration === renderGeneration) return current.token;
        const token = {};
        this.layerEntityTokens.set(id, {renderGeneration, token});
        return token;
    }

    /** Restore entity tokens only while replaying a validated runtime history snapshot. */
    restoreRuntimeHistoryEntityTokens(target: ReadonlyMap<string, object | undefined>): boolean {
        for (const [id, token] of target) {
            const exists = Object.prototype.hasOwnProperty.call(this.layerConfigs, id);
            if (exists !== Boolean(token)) return false;
        }
        target.forEach((token, id) => {
            if (token)
                this.layerEntityTokens.set(id, {renderGeneration: this.renderGenerations.get(id) ?? 0, token});
            else
                this.layerEntityTokens.delete(id);
        });
        return true;
    }

    /** A controller can be detached from the map before its pending React mount settles. */
    destroyController = (controller: DesignerController | undefined | null) => {
        if (!controller) return;
        this.nestedEditingControllers.delete(controller);
        const identity = this.getControllerIdentity(controller);
        if (identity.destroyed) return;
        identity.destroyed = true;
        controller.destroy();
    };

    retainNestedEditingController(controller: DesignerController): void {
        this.nestedEditingControllers.add(controller);
    }

    isNestedEditingController(controller: DesignerController | undefined): boolean {
        return Boolean(controller && this.nestedEditingControllers.has(controller));
    }

    /** Drop a retained navigation owner after its persisted manager snapshot has been copied. */
    releaseNestedEditingController(controller: DesignerController): boolean {
        if (!this.nestedEditingControllers.has(controller)) return false;
        this.destroyController(controller);
        return true;
    }

    getControllerIdentity(controller: object): LayerControllerIdentity {
        let identity = this.controllerIdentities.get(controller);
        if (!identity) {
            identity = {destroyed: false};
            this.controllerIdentities.set(controller, identity);
        }
        return identity;
    }

    private getBindingToken(value: object): object {
        let token = this.bindingTokens.get(value);
        if (!token) {
            token = {};
            this.bindingTokens.set(value, token);
        }
        return token;
    }

    /** Record the framework-owned binding using tokens that do not retain live objects. */
    registerComponentControllerBinding(
        controller: DesignerController,
        layerId: string,
        renderKey: string,
        definition: object,
        bpExecutor: object | null,
        index?: number,
    ): void {
        if (renderKey !== this.getRenderKey(layerId)) return;
        const entityToken = this.getRuntimeEntityToken(layerId);
        if (!entityToken) return;
        this.getControllerIdentity(controller).binding = {
            layerId, entityToken, definition: this.getBindingToken(definition),
            bpExecutor: bpExecutor && this.getBindingToken(bpExecutor), index,
        };
    }

    /**
     * Recognize only a replacement created by ComponentContainer for the same rendered entity.
     * Manually supplied controllers have no binding record and remain strict identity mismatches.
     */
    isControllerContinuation(
        layerId: string,
        previous: LayerControllerIdentity,
        current: LayerControllerIdentity,
    ): boolean {
        if (previous === current || !previous.destroyed || current.destroyed) return false;
        const before = previous.binding;
        const after = current.binding;
        const currentEntityToken = this.getRuntimeEntityToken(layerId);
        return Boolean(before && after
            && before.layerId === layerId && after.layerId === layerId
            && before.entityToken === after.entityToken
            && after.entityToken === currentEntityToken
            && before.definition === after.definition
            && before.bpExecutor === after.bpExecutor
            && before.index === after.index);
    }

    /**
     * 删除元素
     */
    delItem = (ids: string[]) => {
        for (const id of ids) {
            // LoopContainer renders one controller instance per row. Besides
            // the canonical id, ComponentContainer registers each instance as
            // `${id}_${index}`. Deleting only the canonical entry leaves the
            // remaining row controllers and their subscriptions alive.
            const controllerEntries = Object.entries(this.controllers).filter(
                ([key, controller]) => key === id || controller?.config?.base?.id === id
            );
            const controllers = new Set(controllerEntries.map(([, controller]) => controller));
            controllers.forEach((controller) => this.destroyController(controller));
            controllerEntries.forEach(([key]) => delete this.controllers[key]);
            this.readModel?.()?.removeComponentConfig(id);
            this.deleteLayerLayout(id);
            this.renderGenerations.delete(id);
            this.layerEntityTokens.delete(id);
        }
    };

    private deleteLayerLayout(id: string): void {
        if (this.readModel?.()) {
            const layers = {...this.layerConfigs};
            delete layers[id];
            this.layerConfigs = layers;
        } else {
            delete this.localLayerConfigs[id];
        }
    }

    /**
     * 更新布局
     */
    updateLayer = (items: ILayerItem[], reRender: boolean = true) => {
        const model = this.readModel?.();
        const layers = model ? {...this.layerConfigs} : this.localLayerConfigs;
        for (const item of items) {
            const id = String(item.id);
            const oldItem = layers[id];
            if (isEqual(oldItem, item)) continue;
            const merged = ObjectUtil.merge(model ? cloneDeep(oldItem) : oldItem, item);
            layers[id] = reRender ? {...merged} : merged;
        }
        if (model) this.layerConfigs = layers;
    };

    reRenderLayer = () => {
        // An editable layout is already replaced when an edit is committed.
        if (!this.readModel?.()) runInAction(() => this.layerConfigs = {...this.layerConfigs});
    };

    /**
     * 直接删除只能删除type = group的图层数据，要同时删除组件布局数据，需要调用delItem
     * @param ids
     */
    delLayout = (ids: string[]) => {
        for (const id of ids) {
            if (this.layerConfigs[id] && this.layerConfigs[id].type === "group") {
                this.deleteLayerLayout(id);
                this.renderGenerations.delete(id);
                this.layerEntityTokens.delete(id);
            }
        }
    }

    flashGlobalTheme = (newTheme: IThemeItem) => {
        this.controllers && Object.keys(this.controllers).forEach((key: string) => {
            const instance = this.controllers[key];
            if (!instance) return;
            instance.updateTheme(newTheme);
            const model = this.readModel?.();
            const saved = model?.readComponentConfig(key);
            if (model && saved && Object.hasOwn(this.layerConfigs, key)) {
                const next = model.readLayerData().elemConfigs ?? {};
                const themed = instance.getConfig();
                if (themed && Object.hasOwn(themed, 'style')) saved.style = cloneDeep(themed.style);
                else delete saved.style;
                model.replaceComponentConfigs({...next, [key]: saved});
            }
        });
    };


    /**
     * 获取store数据
     */
    readComponentConfig(id: string): DesignerComponentConfigs[string] | undefined {
        const model = this.readModel?.();
        return model ? model.readComponentConfig(id) : this.elemConfigs?.[id];
    }

    rememberMountedComponentConfig(id: string, config: DesignerComponentConfigs[string] | null): void {
        if (config) this.readModel?.()?.rememberComponentConfig(id, config);
    }

    replaceComponentConfigs(configs: DesignerComponentConfigs): void {
        const model = this.readModel?.();
        if (model) model.replaceComponentConfigs(configs);
        else this.elemConfigs = configs;
    }

    getData(): ILayerManager {
        const model = this.readModel?.();
        if (model) return model.readLayerData();
        return {
            layerHeader: this.layerHeader,
            layerTail: this.layerTail,
            layerConfigs: cloneDeep(toJS(this.layerConfigs)),
            elemConfigs: Object.keys(this.layerConfigs).reduce((pre, key) => {
                const controllerConfig = this.controllers[key]?.getConfig?.();
                if (controllerConfig != null) {
                    pre[key] = controllerConfig;
                    return pre;
                }
                const cachedConfig = this.elemConfigs?.[key];
                if (cachedConfig != null)
                    pre[key] = toJS(cachedConfig);
                return pre;
            }, {} as Record<string, any>),
        };
    }

    public init(data: ILayerManager): void {
        this.layerEntityTokens.clear();
        if (data.elemConfigs) {
            // 旧版全局搜索会保存空的 base.id。沿用原图层 ID，保留已有蓝图引用。
            const configs = {...data.elemConfigs};
            for (const [id, config] of Object.entries(configs)) {
                const layer = data.layerConfigs?.[id];
                if (!layer || layer.type === 'group' || !isPlainObject(config) || String(config.base?.id ?? '').trim()) continue;
                const base = config.base ?? {name: layer.name, type: layer.type};
                configs[id] = {...config, base: {...base, id}};
            }
            this.replaceComponentConfigs(configs);
        }
        this.replaceLayout({
            layers: data.layerConfigs || this.layerConfigs,
            header: data.layerHeader || this.layerHeader,
            tail: data.layerTail || this.layerTail,
        });
    }

    public destroy(): void {
        const errors: unknown[] = [];
        new Set(Object.values(this.controllers)).forEach((controller) => {
            try { this.destroyController(controller); } catch (error) { errors.push(error); }
        });
        this.controllers = {};
        this.elemConfigs = {};
        this.replaceLayout({layers: {}});
        this.renderGenerations.clear();
        this.layerEntityTokens.clear();
        if (errors.length) throw new AggregateError(errors, 'Failed to destroy layer controllers.');
    }
}

export default LayerManager;
