/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconData, IconLinkTarget, IconPalette} from '@datavisool/icons';
import {AnimationConfig, BaseInfo, DataConfig, FilterConfig, ThemeConfig} from '@datavisool/sdk/host';
import type {DesignerReactConfigPanel} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';

type LoadConfigPanel = NonNullable<DesignerReactConfigPanel['load']>;

export function stylePanel(load: LoadConfigPanel): DesignerReactConfigPanel {
    return {key: 'style', menu: {name: '样式', icon: IconPalette}, load};
}

export function mappingPanel(load: LoadConfigPanel): DesignerReactConfigPanel {
    return {key: 'mapping', menu: {name: '映射', icon: IconLinkTarget}, load};
}

export const basePanel = {key: 'base', View: BaseInfo} satisfies DesignerReactConfigPanel;
export const animationPanel = {key: 'animation', View: AnimationConfig} satisfies DesignerReactConfigPanel;
export const filterPanel = {key: 'filter', View: FilterConfig} satisfies DesignerReactConfigPanel;
export const themePanel = {key: 'theme', View: ThemeConfig} satisfies DesignerReactConfigPanel;
export const dataPanel = {key: 'data', menu: {name: '数据', icon: IconData}, View: DataConfig} satisfies DesignerReactConfigPanel;
