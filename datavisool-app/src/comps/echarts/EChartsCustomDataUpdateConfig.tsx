/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useState} from 'react';
import {useConfigDraft} from '@/shared/designer/useConfigDraft';
import {getContext} from '@/visloom/index.ts';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {LocalizedText} from '@datavisool/ui/basic';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {ConfigType} from '@/shared/designer/ComponentConfigProps.ts';
import EChartsController from "./EChartsController.ts";
import {FieldChangeData, DatavisoolGUI} from "@datavisool/ui";
import {Control} from "@datavisool/ui";

export default function EChartsCustomDataUpdateConfig(props: ConfigType<EChartsController>) {
    const globalMessage = getContext().get(globalMessageKey);
    const uiTranslate = useDataVisoolUITranslate();
    const {controller} = props;
    const config = controller.getConfig()?.style;

    const codeRef = useConfigDraft(config?.customDataUpdateCode, saved => saved ?? '');

    const [, renderDraft] = useState(0);
    const onFieldChange = (fieldChangeData: FieldChangeData) => {
        const {id, data} = fieldChangeData;
        if (id === 'customDataUpdateCode') {
            codeRef.current = data as string;
            renderDraft(revision => revision + 1);
            return;
        }
        if (id === 'saveDataUpdateFun') {
            controller.update({style: {customDataUpdateCode: codeRef.current}}, {reRender: false});
            globalMessage.success(<LocalizedText source={"保存成功"}/>);
        }
    }

    const schema: Control = {
        key: 'style',
        type: 'grid',
        children: [
            {
                type: 'card-panel',
                label: '自定义ECharts数据更新',
                tip: <p>
                    {uiTranslate("请参考")}{" "}<b><a href='https://echarts.apache.org/zh/api.html#echartsInstance.setOption'
                                 target='_blank'>{uiTranslate("Echarts官方文档")}</a></b> {uiTranslate("更新图表数据")}</p>,
                config: {
                    contentStyle: {
                        padding: 0
                    }
                },
                children: [
                    {
                        id: 'customDataUpdateCode',
                        type: 'code-editor',
                        reRender: true,
                        value: codeRef.current,
                        config: {
                            language: 'javascript',
                            height: 600,
                            fullScreen: true,
                        }
                    }
                ]
            },
            {
                type: 'button',
                id: 'saveDataUpdateFun',
                config: {
                    children: '保存自定义处理函数',
                }
            }
        ]
    }


    return (
        <div style={{padding: 10}}><DatavisoolGUI schema={schema} onFieldChange={onFieldChange}/></div>
    )
}