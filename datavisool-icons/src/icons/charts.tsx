/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {IconBase, type IconProps} from '../IconBase.js';

export function IconAreaChart(props: IconProps) {
    return <IconBase {...props}>
        <path d="M3 4v17h18"/>
        <path d="M7 17v-4l4-5 4 3 5-6v12Z" fill="currentColor" fillOpacity=".18"/>
    </IconBase>;
}

export function IconStackedAreaChart(props: IconProps) {
    return <IconBase {...props}>
        <path d="M3 4v17h18"/>
        <path d="M7 17v-6l4-5 4 2 5-3v12Z" fill="currentColor" fillOpacity=".18"/>
        <path d="m7 14 4-3 4 2 5-3"/>
    </IconBase>;
}

export function IconPercentAreaChart(props: IconProps) {
    return <IconBase {...props}>
        <path d="M3 4v17h18"/>
        <path d="M7 5h13v12H7Z" fill="currentColor" fillOpacity=".18"/>
        <path d="m7 13 4-3 4 2 5-2"/>
    </IconBase>;
}

export function IconBarChart(props: IconProps) {
    return <IconBase {...props}>
        <path d="M3 4v16m4-13h13M7 12h8m-8 5h11"/>
    </IconBase>;
}

export function IconGroupedBarChart(props: IconProps) {
    return <IconBase {...props}>
        <path d="M3 4v16m4-14h11M7 9h7m-7 6h13M7 18h9"/>
    </IconBase>;
}

export function IconStackedBarChart(props: IconProps) {
    return <IconBase {...props}>
        <path d="M3 4v16M7 5h13v5H7zm0 9h10v5H7zm6-9v5m-2 4v5"/>
    </IconBase>;
}

export function IconPercentBarChart(props: IconProps) {
    return <IconBase {...props}>
        <path d="M3 4v16M7 5h13v5H7zm0 9h13v5H7zM12 5v5m4 4v5"/>
    </IconBase>;
}

export function IconRangeBarChart(props: IconProps) {
    return <IconBase {...props}>
        <path d="M3 4v16m3-14h10m-6 6h10M7 18h9M6 4.5v3m10-3v3m-6 3v3m10-3v3M7 16.5v3m9-3v3"/>
    </IconBase>;
}

export function IconColumnChart(props: IconProps) {
    return <IconBase {...props}>
        <path d="M3 4v17h18M7 17v-6m6 6V5m6 12V8"/>
    </IconBase>;
}

export function IconGroupedColumnChart(props: IconProps) {
    return <IconBase {...props}>
        <path d="M3 4v17h18M7 17v-7m3 7v-4m5 4V6m3 11V9"/>
    </IconBase>;
}

export function IconStackedColumnChart(props: IconProps) {
    return <IconBase {...props}>
        <path d="M3 4v17h18M6 9h5v8H6zm8-4h5v12h-5zm-8 8h5m3-3h5"/>
    </IconBase>;
}

export function IconPercentColumnChart(props: IconProps) {
    return <IconBase {...props}>
        <path d="M3 4v17h18M6 5h5v12H6zm8 0h5v12h-5zM6 10h5m3 3h5"/>
    </IconBase>;
}

export function IconRangeColumnChart(props: IconProps) {
    return <IconBase {...props}>
        <path d="M3 4v17h18M7 8v9m6-12v9m6-5v8M5.5 8h3m-3 9h3m3-12h3m-3 9h3m3-5h3m-3 8h3"/>
    </IconBase>;
}

export function IconLineChart(props: IconProps) {
    return <IconBase {...props}>
        <path d="M3 4v17h18M7 15l4-5 4 2 5-6"/>
    </IconBase>;
}

export function IconMultiLineChart(props: IconProps) {
    return <IconBase {...props}>
        <path d="M3 4v17h18M7 11l4-5 4 2 5-3M7 16l4-2 4 2 5-5"/>
    </IconBase>;
}

export function IconStepLineChart(props: IconProps) {
    return <IconBase {...props}>
        <path d="M3 4v17h18M7 16h4v-4h4V8h5"/>
    </IconBase>;
}

export function IconRadarChart(props: IconProps) {
    return <IconBase {...props}>
        <path d="M12 3l8 6-3 11H7L4 9Z"/>
        <path d="m12 7 4 3-1 6H9l-2-5Z" fill="currentColor" fillOpacity=".18"/>
    </IconBase>;
}

export function IconScatterChart(props: IconProps) {
    return <IconBase {...props}>
        <path d="M3 4v17h18"/>
        <g fill="currentColor" stroke="none">
            <circle cx="7" cy="15" r="1.4"/><circle cx="11" cy="9" r="1.4"/>
            <circle cx="14" cy="15" r="1.4"/><circle cx="18" cy="7" r="1.4"/>
        </g>
    </IconBase>;
}

export function IconBubbleChart(props: IconProps) {
    return <IconBase {...props}>
        <circle cx="7" cy="15" r="3.5"/>
        <circle cx="16.5" cy="8" r="4.5"/>
        <circle cx="17" cy="17" r="2"/>
    </IconBase>;
}

export function IconLiquidChart(props: IconProps) {
    return <IconBase {...props}>
        <circle cx="12" cy="12" r="9"/>
        <path d="M3.5 13c3-3 5.5-3 8.5 0s5.5 3 8.5 0"/>
    </IconBase>;
}

export function IconRadialBarChart(props: IconProps) {
    return <IconBase {...props}>
        <path d="M12 3a9 9 0 1 1-8.5 12M12 7a5 5 0 1 1-3 9"/>
        <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/>
    </IconBase>;
}

export function IconRingProgress(props: IconProps) {
    return <IconBase {...props}>
        <circle cx="12" cy="12" r="8.5" strokeOpacity=".36"/>
        <path d="M12 3.5a8.5 8.5 0 1 1-8.5 8.5"/>
    </IconBase>;
}

export function IconRoseChart(props: IconProps) {
    return <IconBase {...props}>
        <path d="M12 12V3a9 9 0 0 1 9 9Zm0 0h5a5 5 0 0 1-5 5Zm0 0v7a7 7 0 0 1-7-7Z"/>
    </IconBase>;
}
