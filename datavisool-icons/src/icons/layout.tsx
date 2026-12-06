/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {IconBase, type IconProps} from '../IconBase.js';

export function IconAlignLeft(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3.5 3v18"/>
            <rect x="7" y="5" width="13" height="5" rx="0.8" fill={props.variant === 'solid' ? 'currentColor' : 'none'}/>
            <rect x="7" y="14" width="8" height="5" rx="0.8" fill={props.variant === 'solid' ? 'currentColor' : 'none'}/>
        </IconBase>
    );
}

export function IconAlignRight(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M20.5 3v18"/>
            <rect x="4" y="5" width="13" height="5" rx="0.8" fill={props.variant === 'solid' ? 'currentColor' : 'none'}/>
            <rect x="9" y="14" width="8" height="5" rx="0.8" fill={props.variant === 'solid' ? 'currentColor' : 'none'}/>
        </IconBase>
    );
}

export function IconAlignCenterX(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M12 2.5V5m0 5v4m0 5v2.5"/>
            <rect x="3" y="5" width="18" height="5" rx="0.8" fill={props.variant === 'solid' ? 'currentColor' : 'none'}/>
            <rect x="7" y="14" width="10" height="5" rx="0.8" fill={props.variant === 'solid' ? 'currentColor' : 'none'}/>
        </IconBase>
    );
}

export function IconAlignTop(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3 3.5h18"/>
            <rect x="5" y="7" width="5" height="13" rx="0.8" fill={props.variant === 'solid' ? 'currentColor' : 'none'}/>
            <rect x="14" y="7" width="5" height="8" rx="0.8" fill={props.variant === 'solid' ? 'currentColor' : 'none'}/>
        </IconBase>
    );
}

export function IconAlignBottom(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3 20.5h18"/>
            <rect x="5" y="4" width="5" height="13" rx="0.8" fill={props.variant === 'solid' ? 'currentColor' : 'none'}/>
            <rect x="14" y="9" width="5" height="8" rx="0.8" fill={props.variant === 'solid' ? 'currentColor' : 'none'}/>
        </IconBase>
    );
}

export function IconAlignCenterY(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M2.5 12H5m5 0h4m5 0h2.5"/>
            <rect x="5" y="3" width="5" height="18" rx="0.8" fill={props.variant === 'solid' ? 'currentColor' : 'none'}/>
            <rect x="14" y="7" width="5" height="10" rx="0.8" fill={props.variant === 'solid' ? 'currentColor' : 'none'}/>
        </IconBase>
    );
}

export function IconGrid(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.2"/>
            <rect x="14" y="3.5" width="6.5" height="6.5" rx="1.2"/>
            <rect x="3.5" y="14" width="6.5" height="6.5" rx="1.2"/>
            <rect x="14" y="14" width="6.5" height="6.5" rx="1.2"/>
        </IconBase>
    );
}

export function IconPanels(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="3" y="3.5" width="18" height="17" rx="2"/>
            <path d="M3 9h18M10 9v11.5"/>
        </IconBase>
    );
}

export function IconTabs(props: IconProps) {
    return <IconBase {...props}>
        <rect x="3" y="5" width="18" height="14" rx="2"/>
        <path d="M3 10h18M10 5v5m6-5v5"/>
    </IconBase>;
}

export function IconCards(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="3" y="8" width="15" height="12" rx="1.5"/>
            <path d="M7 5h12a2 2 0 0 1 2 2v9M6.5 12h8"/>
        </IconBase>
    );
}

export function IconTemplate(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="3" y="3" width="18" height="18" rx="2"/>
            <path d="M3 8h18M10 8v13m3-9h4m-4 4h4"/>
        </IconBase>
    );
}

export function IconLayers(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M2.5 8l9.5-5 9.5 5-9.5 5ZM3 12.5l9 4.8 9-4.8M3 17l9 4.8 9-4.8"/>
        </IconBase>
    );
}

export function IconComponents(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M7 2l4.5 2.5v5L7 12 2.5 9.5v-5ZM17 7l4.5 2.5v5L17 17l-4.5-2.5v-5ZM7 14l4.5 2.5v4L7 23l-4.5-2.5v-4Z"/>
        </IconBase>
    );
}

export function IconGroup(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5"/>
            <rect x="7" y="7" width="7" height="7" rx="1"/>
            <path d="M11 16v1h6v-6h-1"/>
        </IconBase>
    );
}

export function IconUngroup(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="3" y="3" width="11" height="11" rx="1"/>
            <path d="M10 17v4h11V10h-4M6 18l-3 3m0-3v3h3"/>
        </IconBase>
    );
}

export function IconRectangle(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="3" y="5" width="18" height="14" rx="1.5"/>
        </IconBase>
    );
}

export function IconRuler(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3 16L16 3l5 5L8 21ZM13 6l2.5 2.5m-6 .9 1.7 1.7m-5 1.7 2.5 2.5"/>
        </IconBase>
    );
}

export function IconMagnet(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M5 3h4v10a3 3 0 0 0 6 0V3h4v10a7 7 0 0 1-14 0ZM5 7h4m6 0h4"/>
        </IconBase>
    );
}

export function IconTarget(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="12" cy="12" r="7.2"/>
            <circle cx="12" cy="12" r="2.2"/>
            <path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>
        </IconBase>
    );
}

export function IconCursor(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M5 2.5l14 11-7.2 1-3.2 6.8Z"/>
        </IconBase>
    );
}

export function IconHand(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M7.5 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4.5a1.5 1.5 0 0 1 3 0v7c0 4.2-2.3 7-6.3 7-2.9 0-4.3-1.2-5.9-3.3l-4-5.6a1.6 1.6 0 0 1 2.5-1.9Z"/>
        </IconBase>
    );
}

export function IconPointer(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M7 6l12 7-6 .9 2.4 4.6-2.7 1.4-2.1-4.8-3.7 4ZM4 3l1.1 1.1M9 2v1M2 8l2 .3"/>
        </IconBase>
    );
}

export function IconTap(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M9 13V8a1.8 1.8 0 0 1 3.6 0v4l2.7-.6 4.2 1.7-.5 3.6c-.4 2.9-2 4.3-5 4.3h-1.3c-1.6 0-2.9-.8-4-2l-4-4.4a1.4 1.4 0 0 1 1.9-2ZM5.5 8a5.3 5.3 0 0 1 10.6 0"/>
        </IconBase>
    );
}
