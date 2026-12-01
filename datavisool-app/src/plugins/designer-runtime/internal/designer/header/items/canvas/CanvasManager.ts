/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {action, makeObservable, observable, runInAction, toJS} from "mobx";
import AbstractManager from "@/plugins/designer-runtime/internal/designer/manager/core/AbstractManager.ts";
import type {DesignerSceneModel} from '@datavisool/sdk/plugin/contracts/designerModel';
import {ICanvasManager} from "@datavisool/sdk/types";

class CanvasManager extends AbstractManager<ICanvasManager> {

    constructor(private readonly readModel?: () => DesignerSceneModel | undefined) {
        super();
        makeObservable<this, "localCanvasConfig">(this, {
            localCanvasConfig: observable,
            updateCanvasConfig: action,
        })
    }

    private localCanvasConfig: ICanvasManager = {
        rasterize: false, //是否栅格化
        dragStep: 1, //栅格化拖拽步长
        resizeStep: 1, //栅格化缩放步长
        width: 1920, //画布宽
        height: 1080, //画布高
        adaptationType: 'scale', //屏幕适配
        boxSelectionMode: 'intersect' //框选命中模式
    };

    get canvasConfig(): ICanvasManager {
        return this.readModel?.()?.read('canvas') ?? this.localCanvasConfig;
    }

    private set canvasConfig(config: ICanvasManager) {
        const model = this.readModel?.();
        if (model) model.write('canvas', config);
        else this.localCanvasConfig = config;
    }

    updateCanvasConfig = (data: ICanvasManager) => this.canvasConfig = {...this.canvasConfig, ...data};

    public init(data: ICanvasManager): void {
        runInAction(() => {
            this.canvasConfig = data ? {...this.canvasConfig, ...data} : this.canvasConfig;
        })
    }

    public getData = (): ICanvasManager => {
        return toJS(this.canvasConfig!)
    }

    public destroy = () => {
        runInAction(() => {
            this.canvasConfig = {}
        });
    }

}

export default CanvasManager;
