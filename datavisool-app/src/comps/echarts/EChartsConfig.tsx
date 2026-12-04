/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useState} from 'react';
import {useConfigDraft} from '@/shared/designer/useConfigDraft';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {FieldChangeData, DatavisoolGUI} from "@datavisool/ui";
import {Control} from "@datavisool/ui";
import type {ConfigType} from '@/shared/designer/ComponentConfigProps.ts';
import EChartsController from "./EChartsController.ts";


export default function EChartsConfig(props: ConfigType<EChartsController>) {
    const uiTranslate = useDataVisoolUITranslate();
    const {controller} = props;
    const config = controller.getConfig()?.style;

    const codeRef = useConfigDraft(config?.customCode, saved => saved ?? '');

    const [, renderDraft] = useState(0);
    const onFieldChange = (fieldChangeData: FieldChangeData) => {
        const {id, data, dataFragment} = fieldChangeData;
        if (id === 'customCode') {
            codeRef.current = data as string;
            renderDraft(revision => revision + 1);
            return;
        }
        if (id === 'refreshChart')
            controller.update({style: {customCode: codeRef.current}});
        else
            controller.update(dataFragment);
    }

    const schema: Control = {
        key: 'style',
        type: 'grid',
        children: [
            {
                type: 'card-panel',
                label: '自定义Echarts代码',
                tip: <p>
                    {uiTranslate("请参考")}{" "}<b><a href='https://echarts.apache.org/examples/zh/index.html'
                                 target='_blank'>{uiTranslate("Echarts官方文档")}</a></b> {uiTranslate("复制并调试代码")}</p>,
                config: {
                    contentStyle: {
                        padding: 0
                    }
                },
                children: [
                    {
                        id: 'customCode',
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
                id: 'refreshChart',
                config: {
                    children: '刷新图表',
                }
            }
        ]
    }


    return (
        <div style={{padding: 10}}><DatavisoolGUI schema={schema} onFieldChange={onFieldChange}/></div>
    )
}
