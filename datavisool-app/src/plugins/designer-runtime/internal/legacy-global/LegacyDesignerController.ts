/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {AbstractDesignerController, type ComponentDataUpdater} from '@datavisool/sdk/core';
import {ComponentControllerHost, type RuntimeDataAdapter} from '../framework/core/ComponentControllerHost.ts';

/** Controller surface exposed by DataVisoolSDK to previously built remote components. */
export default abstract class LegacyDesignerController<I = any, C = any> extends AbstractDesignerController<I, C> {
    public designerManager?: any;
    private readonly runtimeHost = new ComponentControllerHost(
        this, undefined, (success, fail) => this.createRuntimeDataUpdater(success, fail),
    );

    constructor() {
        super();
        super.bindHost(this.runtimeHost);
    }

    public setRuntimeDataAdapter(adapter?: RuntimeDataAdapter): void {
        this.runtimeHost.setDataAdapter(adapter);
    }

    public createRuntimeDataUpdater(success: (data?: any) => void, fail: () => void): ComponentDataUpdater | null {
        return this.createHostDataUpdater(success, fail);
    }

    public override destroy(): void {
        try { super.destroy(); } finally { this.designerManager = undefined; }
    }
}
