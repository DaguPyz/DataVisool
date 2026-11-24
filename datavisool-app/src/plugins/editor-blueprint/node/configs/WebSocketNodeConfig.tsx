/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useGlobalMessage} from '@/shared/feedback/GlobalMessageContext.ts';
import {LocalizedText} from '@/i18n/LocalizedText.tsx';
import React, {Suspense} from "react";
import {Loading} from "@datavisool/ui";
import {WebSocketConfig} from "@/comps/common-component/data-source-config/WebSocketConfig.tsx";
import type {BlueprintNodeConfigProps} from '../BlueprintNodeConfigProps.ts';
import type {BPWebSocketNodeConfig} from '@datavisool/sdk/plugin/contracts/editorBlueprint';

export const WebSocketNodeConfig: React.FC<BlueprintNodeConfigProps> = (props) => {
    const globalMessage = useGlobalMessage();
    const {controller} = props;
    const config = controller?.getConfig() as BPWebSocketNodeConfig | null | undefined;
    return (
        <div className={'logical-process-node-config'}>
            <Suspense fallback={<Loading/>}>
                <WebSocketConfig data={config?.nodeConfig ?? {}}
                                 onSave={(data) => {
                                     controller?.update({nodeConfig: data});
                                     globalMessage.success(<LocalizedText source={"配置项已刷新"}/>);
                                 }}/>
            </Suspense>
        </div>
    )
}
