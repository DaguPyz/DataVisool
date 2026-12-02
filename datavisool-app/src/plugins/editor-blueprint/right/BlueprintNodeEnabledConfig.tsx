/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import React, {useEffect, useState} from "react";
import type {BlueprintNodeConfigProps} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import {Switch} from "@datavisool/ui";

const BlueprintNodeEnabledConfig: React.FC<BlueprintNodeConfigProps> = ({controller}) => {
    const uiTranslate = useDataVisoolUITranslate();
    const config = controller?.getConfig();
    const [enabled, setEnabled] = useState(config?.enabled ?? true);

    useEffect(() => {
        const syncEnabled = () => setEnabled(controller?.getConfig()?.enabled ?? true);
        syncEnabled();
        return controller?.subscribe(syncEnabled);
    }, [controller, config?.id, config?.enabled]);

    return (
        <div className={'bp-node-common-config'}>
            <div className="bp-config-field">
                <span className="bp-config-label">{uiTranslate("启用")}</span>
                <Switch value={enabled}
                        switchSize="sm"
                        onChange={(nextEnabled) => {
                            setEnabled(nextEnabled);
                            controller?.update({enabled: nextEnabled});
                        }}/>
            </div>
        </div>
    );
};

export default BlueprintNodeEnabledConfig;
