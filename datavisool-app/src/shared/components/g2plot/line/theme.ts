/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ShapeAttrs} from '@antv/g-base';
import type {ComponentBaseProps, IThemeItem} from '@datavisool/sdk/types';
import {cloneDeep} from 'lodash';
import type {WritableLineOptions} from '@/shared/components/g2plot/types';

export interface AntdLineProps extends ComponentBaseProps {
    style?: WritableLineOptions;
}

export function getLineThemePatch(config: Readonly<AntdLineProps>, newTheme: IThemeItem): Partial<AntdLineProps> | undefined {
    if (!newTheme)
        return;
    const {type} = config.base ?? {};
    const styleConfig = cloneDeep(config.style ?? {});
    const {colors: {main, background, mainText, supplementSecond, supplementFirst, subText}} = newTheme;
    //图形
    if (styleConfig?.color) {
        if (type === 'AntdMultiLine')
            styleConfig.color = [main!, mainText!, supplementFirst!, supplementSecond!, subText!, background!];
        else
            styleConfig.color = main;
    }
    //点
    if (styleConfig?.point?.color) {
        if (type === 'AntdMultiLine') {
            (styleConfig!.point as any)!.color = [main!, mainText!, supplementFirst!, supplementSecond!, subText!, background!];
        } else {
            (styleConfig!.point as any)!.color = main;
        }
    }
    //图例
    if ((styleConfig.legend) && (styleConfig.legend.itemName?.style as ShapeAttrs)?.fill)
        (styleConfig!.legend!.itemName!.style as ShapeAttrs).fill = mainText;
    //x轴-文本
    if ((styleConfig?.xAxis) && (styleConfig?.xAxis?.label?.style as ShapeAttrs)?.fill)
        (styleConfig!.xAxis!.label!.style as ShapeAttrs).fill = mainText;
    //x轴-标题
    if ((styleConfig?.xAxis) && (styleConfig?.xAxis?.title as ShapeAttrs)?.fill)
        (styleConfig!.xAxis!.title!.style as ShapeAttrs).fill = mainText;
    //x轴-轴线
    if ((styleConfig?.xAxis) && (styleConfig?.xAxis?.line?.style as ShapeAttrs)?.stroke)
        (styleConfig!.xAxis!.line!.style as ShapeAttrs).stroke = supplementSecond;
    //x轴-网格线
    if ((styleConfig?.xAxis) && (styleConfig?.xAxis?.grid?.line?.style as ShapeAttrs)?.stroke)
        (styleConfig!.xAxis!.grid!.line!.style as ShapeAttrs).stroke = subText;
    //x轴-刻度线
    if ((styleConfig?.xAxis) && (styleConfig?.xAxis?.tickLine?.style as ShapeAttrs)?.stroke)
        (styleConfig!.xAxis!.tickLine!.style as ShapeAttrs).stroke = supplementFirst;
    //x轴-子刻度线
    if ((styleConfig?.xAxis) && (styleConfig?.xAxis?.subTickLine?.style as ShapeAttrs)?.stroke)
        (styleConfig!.xAxis!.subTickLine!.style as ShapeAttrs).stroke = subText;
    //y轴-文本
    if ((styleConfig?.yAxis) && (styleConfig?.yAxis?.label?.style as ShapeAttrs)?.fill)
        (styleConfig!.yAxis!.label!.style as ShapeAttrs).fill = mainText;
    //y轴-标题
    if ((styleConfig?.yAxis) && (styleConfig?.yAxis?.title as ShapeAttrs)?.fill)
        (styleConfig!.yAxis!.title!.style as ShapeAttrs).fill = mainText;
    //y轴-轴线
    if ((styleConfig?.yAxis) && (styleConfig?.yAxis?.line?.style as ShapeAttrs)?.stroke)
        (styleConfig!.yAxis!.line!.style as ShapeAttrs).stroke = supplementSecond;
    //y轴-网格线
    if ((styleConfig?.yAxis) && (styleConfig?.yAxis?.grid?.line?.style as ShapeAttrs)?.stroke)
        (styleConfig!.yAxis!.grid!.line!.style as ShapeAttrs).stroke = subText;
    //y轴-刻度线
    if ((styleConfig?.yAxis) && (styleConfig?.yAxis?.tickLine?.style as ShapeAttrs)?.stroke)
        (styleConfig!.yAxis!.tickLine!.style as ShapeAttrs).stroke = supplementFirst;
    //y轴-子刻度线
    if ((styleConfig?.yAxis) && (styleConfig?.yAxis?.subTickLine?.style as ShapeAttrs)?.stroke)
        (styleConfig!.yAxis!.subTickLine!.style as ShapeAttrs).stroke = subText;
    return {style: styleConfig};
}
