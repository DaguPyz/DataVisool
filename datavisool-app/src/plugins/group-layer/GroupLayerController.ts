/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {AbstractDesignerController} from '@datavisool/sdk/core';
import type {DesignerLayerRenderMount} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {DesignerMode, type ComponentBaseProps} from '@datavisool/sdk/types';

interface GroupLayerInstance {
    updateVisible(visible: boolean): void;
    setClickHandler(handler: (() => void) | undefined): void;
}

export default class GroupLayerController extends AbstractDesignerController<GroupLayerInstance, ComponentBaseProps> {
    async createGroupLayerInstance(container: HTMLElement, config: ComponentBaseProps, instance: GroupLayerInstance,
                                   emit: DesignerLayerRenderMount['emit'], mode: DesignerMode): Promise<void> {
        this.container = container;
        this.config = config;
        this.instance = instance;
        instance.setClickHandler(() => emit('click', this.config));
        if (mode !== DesignerMode.EDIT) emit('loaded', config);
    }

    getConfig(): ComponentBaseProps | null {
        return this.config;
    }

    update(): void {}

    override setVisible(visible: boolean): void {
        this.instance?.updateVisible(visible);
    }

    override destroy(): void {
        this.instance?.setClickHandler(undefined);
        super.destroy();
    }
}
