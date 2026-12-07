/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {getContext} from '@/visloom/index.ts';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {LocalizedText} from '@datavisool/ui/basic';
import React, {useCallback} from 'react';
import type {ScreenReferenceController} from "./ScreenReferenceController.ts";
import type {ConfigType} from '@/shared/designer/ComponentConfigProps.ts';
import {URLUtil} from "@datavisool/sdk";
import {FieldChangeData, DatavisoolGUI} from "@datavisool/ui";
import {Control} from "@datavisool/ui";

export const ScreenReferenceConfig: React.FC<ConfigType<ScreenReferenceController>> = ({controller}) => {
    const context = getContext();
    const globalMessage = context.get(globalMessageKey);
    const backendRequest = context.get(backendRequestKey);
    const screenId = controller.getConfig()?.style?.screenId;
    const {id: projectId} = URLUtil.parseUrlParams();

    const searchScreens = useCallback(async (search: string) => {
        const params = new URLSearchParams({search});
        if (screenId) params.set('current', screenId);
        if (projectId) params.set('exclude', projectId);
        const response = await backendRequest.get<{name: string; id: string}[]>(`/api/project/quickSearch?${params}`);
        return response?.map(({name, id}) => ({label: name, value: id})) ?? [];
    }, [backendRequest, projectId, screenId]);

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
                value: screenId,
                config: {
                    showSearch: true,
                    handleSearch: searchScreens,
                }
            }
        ]
    }


    return (
        <div style={{padding: 10}}><DatavisoolGUI schema={schema} onFieldChange={onFieldChange}/></div>
    )
}
