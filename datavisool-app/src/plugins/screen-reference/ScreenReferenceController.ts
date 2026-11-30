/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type {UpdateOptions} from "@datavisool/sdk/types";
import AbstractDesignerController from "@/framework/core/AbstractDesignerController";
import type {ScreenReferenceComponentProps, ScreenReferenceComponentRef} from './ScreenReferenceComponent.tsx';
import {ObjectUtil} from "@datavisool/sdk";
import type {BPExecutor} from "@datavisool/sdk/core";
import ComponentUtil from "@/util/ComponentUtil.ts";
import type {DesignerComponentCanvasHost} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';

export class ScreenReferenceController extends AbstractDesignerController<ScreenReferenceComponentRef, ScreenReferenceComponentProps> {
    private host?: DesignerComponentCanvasHost;
    private request?: BackendRequestService;
    private messages?: GlobalMessageService;

    bindCanvas(host: DesignerComponentCanvasHost, request: BackendRequestService, messages: GlobalMessageService): void {
        this.host = host;
        this.request = request;
        this.messages = messages;
    }

    async searchScreens(params: URLSearchParams): Promise<{label: string; value: string}[]> {
        const response = await this.request?.get<{name: string; id: string}[]>(`/api/project/quickSearch?${params}`);
        return response?.map(({name, id}) => ({label: name, value: id})) ?? [];
    }

    async create(container: HTMLElement, config: ScreenReferenceComponentProps, bpExecutor: BPExecutor, index?: number): Promise<void> {
        await super.create(container, config, bpExecutor, index);
        const {default: ScreenReferenceComponent} = await import('./ScreenReferenceComponent.tsx');
        if (this.container !== container) return;
        if (!this.host || !this.messages) throw new Error('大屏引用缺少子画布宿主');
        this.instance = await ComponentUtil.createAndRender<ScreenReferenceComponentRef>(container, ScreenReferenceComponent, {
            ...config,
            openCanvas: this.host.openReferencedCanvas,
            messages: this.messages,
        });
    }

    destroy(): void {
        this.instance = null;
        this.config = null;
        this.host = undefined;
        this.request = undefined;
        this.messages = undefined;
        super.destroy();
    }

    getConfig(): ScreenReferenceComponentProps | null {
        return this.config;
    }

    update(config: ScreenReferenceComponentProps, upOp?: UpdateOptions | undefined): void {
        this.config = ObjectUtil.merge(this.config, config);
        upOp = upOp || {reRender: true};
        if (upOp.reRender)
            this.instance?.updateConfig(this.config!);
    }

    registerEvent() {
        const nodeId = this.config?.base?.id ?? '';
        const executor = this.bpExecutor;
        this.instance?.setEventHandler({
            click: () => executor?.triggerComponentEvent(nodeId!, "click", this.config, this.index),
        })
    }


    setVisible(visible: boolean) {
        this.instance?.changeVisible(visible);
    }
}
