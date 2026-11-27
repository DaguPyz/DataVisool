/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useGlobalMessage} from '@/shared/feedback/GlobalMessageContext.ts';
import {LocalizedText} from '@/i18n/LocalizedText.tsx';
import React from 'react';
import {ScreenReferenceController} from "./ScreenReferenceController.ts";
import type {ConfigType} from '@/shared/designer/ComponentConfigProps.ts';
import {URLUtil} from "@datavisool/sdk";
import {getContext} from '@/visloom/index.ts';
import {FieldChangeData, DatavisoolGUI} from "@datavisool/ui";
import {Control} from "@datavisool/ui";

export const ScreenReferenceConfig: React.FC<ConfigType<ScreenReferenceController>> = ({controller}) => {
    const globalMessage = useGlobalMessage();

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
                        const response = await getContext().get('backendRequest').get<any>(`/api/project/quickSearch?${params}`)
                        if (response !== null)
                            return response?.map((item: any) => ({label: item.name, value: item.id}));
                        else
                            return [];
                    }
                }
            }
        ]
    }


    return (
        <div style={{padding: 10}}><DatavisoolGUI schema={schema} onFieldChange={onFieldChange}/></div>
    )
}
