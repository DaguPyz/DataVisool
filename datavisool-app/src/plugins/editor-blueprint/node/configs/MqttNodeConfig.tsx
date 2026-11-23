/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {LocalizedText} from '@/i18n/LocalizedText.tsx';
import React, {Suspense} from "react";
import {Loading, globalMessage} from "@datavisool/ui";
import type {BlueprintNodeConfigProps} from '../BlueprintNodeConfigProps.ts';
import type {BPMqttNodeConfig} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import {MQTTConfig} from "@/comps/common-component/data-source-config/MQTTConfig.tsx";

export const MqttNodeConfig: React.FC<BlueprintNodeConfigProps> = (props) => {
    const {controller} = props;
    const config = controller?.getConfig() as BPMqttNodeConfig | null | undefined;
    return (
        <div className={'logical-process-node-config'}>
            <Suspense fallback={<Loading/>}>
                <MQTTConfig data={config?.nodeConfig ?? {}}
                            onSave={(data) => {
                                controller?.update({nodeConfig: data});
                                globalMessage.messageApi?.success(<LocalizedText source={"配置项已刷新"}/>);
                            }}/>
            </Suspense>
        </div>
    )
}
