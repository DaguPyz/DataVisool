/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {Suspense} from "react";
import type {BlueprintNodeConfigProps, BPLogicalProcessNodeConfig} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import {CodeEditor, Loading} from "@datavisool/ui";

export const LogicalProcessNodeConfig = (props: BlueprintNodeConfigProps) => {
    const {controller} = props;
    const config = controller?.getConfig() as BPLogicalProcessNodeConfig | null | undefined;
    const handleCode = config?.handler ?? "function handle(data) { \n \n}";
    const onCodeChange = (handler?: string) => {
        if (handler !== undefined) controller?.update({handler});
    };
    return (
        <div className={'logical-process-node-config'}>
            <Suspense fallback={<Loading/>}>
                <CodeEditor value={handleCode} onChange={onCodeChange} height={260} fullScreen={true}
                            showStatusBar={false}
                            language={'javascript'}/>
            </Suspense>
        </div>
    )
}
