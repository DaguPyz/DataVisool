/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ShapeAttrs} from '@antv/g-base';
import type {ComponentBaseProps, IThemeItem} from '@datavisool/sdk/types';
import {cloneDeep} from 'lodash';
import type {WritableAreaOptions} from '@/shared/components/g2plot/types';

export interface AntdAreaProps extends ComponentBaseProps {
    style?: WritableAreaOptions;
}

export function getAreaThemePatch(config: Readonly<AntdAreaProps>, newTheme: IThemeItem): Partial<AntdAreaProps> | undefined {
    const {type} = config.base ?? {};
    if (!newTheme)
        return;
    const styleConfig = cloneDeep(config.style ?? {});
    const {colors: {main, mainText, subText, supplementFirst, supplementSecond}} = newTheme;
    //图形
    if (styleConfig?.color) {
        if (type === 'AntdBaseArea')
            styleConfig.color = main;
        else
            styleConfig.color = [main!, supplementFirst!, supplementSecond!];
    }
    if ((styleConfig?.areaStyle as ShapeAttrs)?.fill)
        (styleConfig.areaStyle as ShapeAttrs).fill = main
    //点
    if ((styleConfig?.point) && (styleConfig?.point?.style as ShapeAttrs))
        (styleConfig!.point!.style as ShapeAttrs).fill = main;
    //线
    if ((styleConfig?.line) && (styleConfig?.line?.style as ShapeAttrs))
        (styleConfig!.line!.style as ShapeAttrs).stroke = main;
    //图例
    if ((styleConfig.legend) && (styleConfig.legend.itemName?.style as ShapeAttrs))
        (styleConfig!.legend!.itemName!.style as ShapeAttrs).fill = mainText;
    //x轴-文本
    if ((styleConfig?.xAxis) && (styleConfig?.xAxis?.label?.style as ShapeAttrs))
        (styleConfig!.xAxis!.label!.style as ShapeAttrs).fill = subText;
    //x轴-标题
    if ((styleConfig?.xAxis) && (styleConfig?.xAxis?.title as ShapeAttrs))
        (styleConfig!.xAxis!.title!.style as ShapeAttrs).fill = mainText;
    //x轴-轴线
    if ((styleConfig?.xAxis) && (styleConfig?.xAxis?.line?.style as ShapeAttrs))
        (styleConfig!.xAxis!.line!.style as ShapeAttrs).stroke = supplementFirst;
    //x轴-网格线
    if ((styleConfig?.xAxis) && (styleConfig?.xAxis?.grid?.line?.style as ShapeAttrs))
        (styleConfig!.xAxis!.grid!.line!.style as ShapeAttrs).stroke = supplementFirst;
    //x轴-刻度线
    if ((styleConfig?.xAxis) && (styleConfig?.xAxis?.tickLine?.style as ShapeAttrs))
        (styleConfig!.xAxis!.tickLine!.style as ShapeAttrs).stroke = supplementSecond;
    //x轴-子刻度线
    if ((styleConfig?.xAxis) && (styleConfig?.xAxis?.subTickLine?.style as ShapeAttrs))
        (styleConfig!.xAxis!.subTickLine!.style as ShapeAttrs).stroke = supplementSecond;
    //y轴-文本
    if ((styleConfig?.yAxis) && (styleConfig?.yAxis?.label?.style as ShapeAttrs))
        (styleConfig!.yAxis!.label!.style as ShapeAttrs).fill = subText;
    //y轴-标题
    if ((styleConfig?.yAxis) && (styleConfig?.yAxis?.title as ShapeAttrs))
        (styleConfig!.yAxis!.title!.style as ShapeAttrs).fill = mainText;
    //y轴-轴线
    if ((styleConfig?.yAxis) && (styleConfig?.yAxis?.line?.style as ShapeAttrs))
        (styleConfig!.yAxis!.line!.style as ShapeAttrs).stroke = supplementFirst;
    //y轴-网格线
    if ((styleConfig?.yAxis) && (styleConfig?.yAxis?.grid?.line?.style as ShapeAttrs))
        (styleConfig!.yAxis!.grid!.line!.style as ShapeAttrs).stroke = supplementFirst;
    //y轴-刻度线
    if ((styleConfig?.yAxis) && (styleConfig?.yAxis?.tickLine?.style as ShapeAttrs))
        (styleConfig!.yAxis!.tickLine!.style as ShapeAttrs).stroke = supplementSecond;
    //y轴-子刻度线
    if ((styleConfig?.yAxis) && (styleConfig?.yAxis?.subTickLine?.style as ShapeAttrs))
        (styleConfig!.yAxis!.subTickLine!.style as ShapeAttrs).stroke = supplementSecond;
    return {style: styleConfig};
}
