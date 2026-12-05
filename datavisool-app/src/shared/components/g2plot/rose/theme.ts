/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ShapeAttrs} from '@antv/g-base';
import type {ComponentBaseProps, IThemeItem} from '@datavisool/sdk/types';
import {cloneDeep} from 'lodash';
import type {WritableRoseOptions} from '@/shared/components/g2plot/types';

export interface AntdRoseProps extends ComponentBaseProps {
    style?: WritableRoseOptions;
}

export function getRoseThemePatch(config: Readonly<AntdRoseProps>, newTheme: IThemeItem): Partial<AntdRoseProps> | undefined {
    if (!newTheme) return;
    const styleConfig = cloneDeep(config.style ?? {});
    const {colors: {main, mainText, supplementSecond, background, supplementFirst, subText}} = newTheme;
    //图形
    if (styleConfig?.color) {
        styleConfig.color = [main!, mainText!, subText!, supplementFirst!, supplementSecond!];
    }
    //图例
    if ((styleConfig.legend) && (styleConfig.legend.itemName?.style as ShapeAttrs)?.fill)
        (styleConfig!.legend!.itemName!.style as ShapeAttrs).fill = mainText;
    //描边
    if ((styleConfig?.sectorStyle) && (styleConfig?.sectorStyle as ShapeAttrs))
        (styleConfig!.sectorStyle as ShapeAttrs).stroke = background;
    //标签
    if ((styleConfig?.label) && (styleConfig?.label?.style as ShapeAttrs))
        (styleConfig!.label!.style as ShapeAttrs).fill = mainText;
    return {style: styleConfig};
}
