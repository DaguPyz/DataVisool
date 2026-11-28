/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type {MenuInfo} from "@datavisool/sdk/core";
import {IconColorFilter, IconData, IconLinkTarget, IconSliders, IconControls, IconSwatches} from "@datavisool/icons";

export const getDefaultMenuList = (): Array<MenuInfo> => {
    return [
        {
            icon: IconControls,
            name: '基础',
            key: 'base',
        },
        {
            icon: IconSliders,
            name: '样式',
            key: 'style',
        },
        {
            icon: IconData,
            name: '数据',
            key: 'data',
        },
        {
            icon: IconLinkTarget,
            name: '映射',
            key: 'mapping',
        },
        {
            icon: IconColorFilter,
            name: '滤镜',
            key: 'filter',
        },
        // {
        //     icon: VideoCameraFilled,
        //     name: '动画',
        //     key: 'animation',
        // },
        {
            icon: IconSwatches,
            name: '主题',
            key: 'theme',
        }
    ];
}
