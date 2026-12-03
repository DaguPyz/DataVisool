/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {getContext} from '@/visloom/index.ts';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {LocalizedText} from '@datavisool/ui/basic';
import React from 'react';
import {ScreenReferenceController} from "./ScreenReferenceController.ts";
import type {ConfigType} from '@/shared/designer/ComponentConfigProps.ts';
import {URLUtil} from "@datavisool/sdk";
import {FieldChangeData, DatavisoolGUI} from "@datavisool/ui";
import {Control} from "@datavisool/ui";

export const ScreenReferenceConfig: React.FC<ConfigType<ScreenReferenceController>> = ({controller}) => {
    const globalMessage = getContext().get(globalMessageKey);

    const config = controller.getConfig()?.style;
    const {id: projectId} = URLUtil.parseUrlParams();

    const onFieldChange = (fieldChangeData: FieldChangeData) => {
        const {dataFragment, data} = fieldChangeData;
        if (data === projectId) {
            globalMessage.error(<LocalizedText source={"大屏ID不能引用自身"}/>);
            return;
        }
        controller.update(dataFragment);
    }

    const schema: Control = {
        type: "grid",
        key: "style",
        children: [
            {
                key: "screenId",
                type: "select",
                label: "大屏ID",
                value: config?.screenId,
                config: {
                    showSearch: true,
                    handleSearch: async (search: string) => {
                        const params = new URLSearchParams({
                            current: config?.screenId ?? "",
                            exclude: projectId ?? "",
                            search,
                        });
                        return controller.searchScreens(params);
                    }
                }
            }
        ]
    }


    return (
        <div style={{padding: 10}}><DatavisoolGUI schema={schema} onFieldChange={onFieldChange}/></div>
    )
}
