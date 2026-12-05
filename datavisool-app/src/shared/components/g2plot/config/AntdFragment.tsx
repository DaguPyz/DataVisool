/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import React from "react";
import AxisConfig from "./axis/AxisConfig";
import {Axis} from "@antv/g2plot";
import {WritableOptions} from "@/shared/components/g2plot/types";

export interface AntdCartesianCoordinateSysProps {
    config?: WritableOptions;

    onChange(config?: WritableOptions): void;
}

export const AntdCartesianCoordinateSys: React.FC<AntdCartesianCoordinateSysProps> = ({config, onChange}) => {
    const uiTranslate = useDataVisoolUITranslate();

    const xAxisChange = (data?: Axis) => {
        onChange({xAxis: data});
    }
    const yAxisChange = (data?: Axis) => {
        onChange({yAxis: data});
    }

    return (
        <>
            <AxisConfig title={uiTranslate("X轴")} config={config?.xAxis}
                        onChange={xAxisChange}/>
            <AxisConfig title={uiTranslate("Y轴")} config={config?.yAxis}
                        onChange={yAxisChange}/>
        </>
    )
}
