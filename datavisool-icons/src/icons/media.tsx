/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {IconBase, type IconProps} from '../IconBase.js';

export function IconBox(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3 7l9-4 9 4v10l-9 4-9-4ZM3 7l9 4 9-4m-9 4v10M7.5 5l9 4"/>
        </IconBase>
    );
}

export function IconCube(props: IconProps) {
    if (props.variant === 'solid') {
        return (
            <IconBase {...props}>
                <path d="M12 2l8.8 4.8L12 11.5 3.2 6.8ZM2.5 8.6l8.6 4.7v8.5l-8.6-4.9Zm19 0v8.3l-8.6 4.9v-8.5Z" fill="currentColor" stroke="none" fillRule="evenodd"/>
            </IconBase>
        );
    }
    return (
        <IconBase {...props}>
            <path d="M12 2.5l9 5v9l-9 5-9-5v-9ZM3.2 7.5l8.8 5 8.8-5m-8.8 5v9"/>
        </IconBase>
    );
}

export function IconCamera(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3 7h4l2-3h6l2 3h4v13H3Z"/>
            <circle cx="12" cy="13.5" r="3.5"/>
        </IconBase>
    );
}

export function IconImage(props: IconProps) {
    if (props.variant === 'solid') {
        return (
            <IconBase {...props}>
                <path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm3.1 3.2a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4ZM5 17.7v1.1h14v-3l-3.7-4.6-4.2 5.3-2.6-2.8Z" fill="currentColor" stroke="none" fillRule="evenodd"/>
            </IconBase>
        );
    }
    return (
        <IconBase {...props}>
            <rect x="3" y="3" width="18" height="18" rx="2"/>
            <circle cx="8" cy="8" r="1.6"/>
            <path d="M3.5 17l5-5 3 3 4.5-6 5 6.5"/>
        </IconBase>
    );
}

export function IconLandscape(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="2.5" y="4" width="19" height="16" rx="2"/>
            <path d="M3 16l5-5 4.1 4.2 3.2-3.1 5.6 5.5"/>
            <circle cx="16" cy="8.5" r="1.5" fill="currentColor" stroke="none" fillRule="evenodd"/>
        </IconBase>
    );
}

export function IconPlayCircle(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="12" cy="12" r="9"/>
            <path d="M10 8l6 4-6 4Z"/>
        </IconBase>
    );
}

export function IconPlay(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M6.5 3.5l14 8.5-14 8.5Z" fill={props.variant === 'solid' ? 'currentColor' : 'none'}/>
        </IconBase>
    );
}

export function IconFilm(props: IconProps) {
    if (props.variant === 'solid') {
        return (
            <IconBase {...props}>
                <path d="M4 3.5h16c1.2 0 2 1 2 2v13c0 1-.8 2-2 2H4c-1.2 0-2-1-2-2v-13c0-1 .8-2 2-2Zm5.5 5v7l6-3.5ZM4 6v2h2V6Zm0 5v2h2v-2Zm0 5v2h2v-2ZM18 6v2h2V6Zm0 5v2h2v-2Zm0 5v2h2v-2Z" fill="currentColor" stroke="none" fillRule="evenodd"/>
            </IconBase>
        );
    }
    return (
        <IconBase {...props}>
            <rect x="2.5" y="4" width="19" height="16" rx="1.5"/>
            <path d="M6 4v16m12-16v16M3 9h3m-3 6h3m12-6h3m-3 6h3m-11.4-6 4.8 3-4.8 3Z"/>
        </IconBase>
    );
}

export function IconVideoCamera(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="2.5" y="5.5" width="13" height="13" rx="2"/>
            <path d="M15.5 9l6-3.2v12.4l-6-3.2"/>
        </IconBase>
    );
}

export function IconFontSize(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M2.5 18.5L8 4.5l5.5 14m-9-4.5h7m3.5-4h7m-3.5 0v9"/>
        </IconBase>
    );
}

export function IconText(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3 4h18v4m-18 0V4m9 0v16m-4 0h8"/>
        </IconBase>
    );
}

export function IconSwatches(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M4 3h6v14a3 3 0 0 1-6 0ZM10 11l5-6 4 4-9 10M12 15h8v5H7"/>
            <circle cx="7" cy="17" r="1" fill="currentColor" stroke="none" fillRule="evenodd"/>
        </IconBase>
    );
}

export function IconPalette(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M12 3a9 9 0 1 0 .2 18c2.1 0 3.2-1.6 2.2-3.2l-.8-1.3c-.6-1 .1-2 1.4-2h2.6c2.4 0 3.8-1.8 3.3-4.3A9 9 0 0 0 12 3Z"/>
            <circle cx="7" cy="11" r="1.2" fill="currentColor" stroke="none" fillRule="evenodd"/>
            <circle cx="10" cy="7.5" r="1.2" fill="currentColor" stroke="none" fillRule="evenodd"/>
            <circle cx="14.5" cy="7.7" r="1.2" fill="currentColor" stroke="none" fillRule="evenodd"/>
            <circle cx="17.5" cy="11" r="1.1" fill="currentColor" stroke="none" fillRule="evenodd"/>
        </IconBase>
    );
}

export function IconColorFilter(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="12" cy="8" r="5"/>
            <circle cx="8" cy="15.5" r="5"/>
            <circle cx="16" cy="15.5" r="5"/>
        </IconBase>
    );
}

export function IconBrightness(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="12" cy="12" r="4"/>
            <path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>
        </IconBase>
    );
}

export function IconContrast(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="12" cy="12" r="9"/>
            <path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" stroke="none" fillRule="evenodd"/>
        </IconBase>
    );
}

export function IconLightbulb(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M8 16c0-2.5-3-3.8-3-7.2A7 7 0 0 1 19 9c0 3.3-3 4.7-3 7Zm1 3h6m-5 3h4"/>
        </IconBase>
    );
}

export function IconSun(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="12" cy="12" r="4.8"/>
            <path d="M12 1.8V4m0 16v2.2M1.8 12H4m16 0h2.2M4.8 4.8l1.6 1.6m11.2 11.2 1.6 1.6M4.8 19.2l1.6-1.6M17.6 6.4l1.6-1.6"/>
        </IconBase>
    );
}

export function IconDaylight(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M4 16h16M2 20h20M7 16a5 5 0 0 1 10 0M12 3v3M3.8 7.5l2.4 2M20.2 7.5l-2.4 2"/>
        </IconBase>
    );
}

export function IconMoon(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M19.6 15.2a8.5 8.5 0 0 1-10.8-11A9 9 0 1 0 20.8 15Z"/>
        </IconBase>
    );
}

export function IconEarth(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="12" cy="12" r="9"/>
            <path d="M6 5.5l.9 4.2L10 11l.5 3-2.2.8.2 3.7m6.1-14.7L13 7l2.2 2.4h3.1l1.8 2.1m-3.8 1.4 2.7.6-1.5 3.6-2.1 1-1.2-2.9Z"/>
        </IconBase>
    );
}

export function IconGlobe(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="12" cy="12" r="9"/>
            <ellipse cx="12" cy="12" rx="4" ry="9"/>
            <path d="M3.5 9h17m-17 6h17"/>
        </IconBase>
    );
}

export function IconMountain(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M2 20L10 5l4.2 8 2.7-4.5L22 20ZM7.7 9.5 10 12l2.2-2.5"/>
        </IconBase>
    );
}

export function IconMap(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M2.5 6l6.5-3 6 3 6.5-3v15L15 21l-6-3-6.5 3ZM9 3v15m6-12v15"/>
        </IconBase>
    );
}

export function IconThermometer(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M9 5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0Zm3 3v9"/>
            <circle cx="12" cy="17.5" r="1.8" fill="currentColor" stroke="none" fillRule="evenodd"/>
        </IconBase>
    );
}
