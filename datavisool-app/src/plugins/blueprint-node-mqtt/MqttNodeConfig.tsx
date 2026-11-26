/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {GlobalMessageContext} from '@/shared/feedback/GlobalMessageContext.ts';
import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {LocalizedText} from '@/i18n/LocalizedText.tsx';
import React, {Suspense} from "react";
import {Loading} from "@datavisool/ui";
import type {BlueprintNodeConfigProps, BPMqttNodeConfig} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import {MQTTConfig} from "@/comps/common-component/data-source-config/MQTTConfig.tsx";

export const MqttNodeConfig: React.FC<BlueprintNodeConfigProps & {globalMessage: GlobalMessageService}> = ({controller, globalMessage}) => {
    const config = controller?.getConfig() as BPMqttNodeConfig | null | undefined;
    return (
        <div className={'logical-process-node-config'}>
            <GlobalMessageContext.Provider value={globalMessage}>
                <Suspense fallback={<Loading/>}>
                    <MQTTConfig data={config?.nodeConfig ?? {}}
                        onSave={(data) => {
                            controller.update({nodeConfig: data});
                            globalMessage.success(<LocalizedText source={"配置项已刷新"}/>);
                        }}/>
                </Suspense>
            </GlobalMessageContext.Provider>
        </div>
    )
}
