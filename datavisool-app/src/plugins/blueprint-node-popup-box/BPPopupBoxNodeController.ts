/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {AbstractBPNodeController} from '@/framework/blueprint/AbstractBPNodeController.ts';
import type {BPPopupBoxNodeConfig, BlueprintNodeExecutionContext} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {AnchorPointType, NodeInfoType} from "@datavisool/sdk/types";


export default class BPPopupBoxNodeController extends AbstractBPNodeController<BPPopupBoxNodeConfig> {
    private readonly popups = new Set<() => void>();

    constructor(config?: BPPopupBoxNodeConfig, private readonly globalMessage?: GlobalMessageService) {
        super(config);
    }

    execute(context: BlueprintNodeExecutionContext): void {
        const config = this.config;
        if (!config || !context.isActive()) return;
        const {title, titleColor, background, nodeId} = config;
        // Popup rendering needs React and the DOM. Keep those dependencies out
        // of the persisted-node registry until a runtime graph actually opens it.
        void import('./showModal.ts').then(({showModal}) => {
            const isActive = () => this.config === config && context.isActive();
            return showModal({titleColor, title, background, nodeId}, context.scene, this.globalMessage, isActive, this.trackPopup);
        }).catch(error => console.error('打开蓝图弹框失败', error));
    }

    private trackPopup = (destroy: () => void): (() => void) => {
        this.popups.add(destroy);
        return () => { this.popups.delete(destroy); };
    };

    destroy(): void {
        super.destroy();
        const errors: unknown[] = [];
        for (const destroy of [...this.popups].reverse()) {
            try { destroy(); } catch (error) { errors.push(error); }
        }
        this.popups.clear();
        if (errors.length) throw new AggregateError(errors, 'Failed to close blueprint popups.');
    }

    getNodeInfo(nodeId: string): NodeInfoType | null {
        return {
            id: nodeId,
            name: "弹框",
            type: "BPPopupBoxNode",
            input: [
                {
                    id: nodeId + ':open:' + AnchorPointType.INPUT,
                    name: "打开",
                    type: AnchorPointType.INPUT
                }
            ],
            output: []
        };
    }


}
