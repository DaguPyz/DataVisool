/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {IconBase, type IconProps} from '../IconBase.js';

export function IconPlusCircle(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="12" cy="12" r="9"/>
            <path d="M8 12h8m-4-4v8"/>
        </IconBase>
    );
}

export function IconCheck(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M4 12l5 5L20 6"/>
        </IconBase>
    );
}

export function IconCheckSmall(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M7 12l3.5 3.5 7-7"/>
        </IconBase>
    );
}

export function IconEraser(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M4 12l8-8a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3l-8 8H9l-5-5a2 2 0 0 1 0-3ZM7 9l8 8m-4 3h10"/>
        </IconBase>
    );
}

export function IconCopy(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="8" y="8" width="12" height="13" rx="2"/>
            <path d="M16 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v10c0 1 .5 2 2 2"/>
        </IconBase>
    );
}

export function IconCopyDocument(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M8 7h8l4 4v9H8ZM16 7v5h4M5 16H3V3h10v1"/>
        </IconBase>
    );
}

export function IconRemove(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M4 6h16M9 6V3h6v3M6 9l1 11h10l1-11M10 14h4"/>
        </IconBase>
    );
}

export function IconBackspace(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3 12l6-7h12v14H9ZM12 9l5 6m0-6-5 6"/>
        </IconBase>
    );
}

export function IconPencil(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M4 16l11-11 4 4L8 20l-5 1ZM13 7l4 4m0-8 1-1 4 4-1 1"/>
        </IconBase>
    );
}

export function IconEditDocument(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M11 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-6M9 12l9-9 3 3-9 9-4 1Z"/>
        </IconBase>
    );
}

export function IconSearch(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="10" cy="10" r="6.5"/>
            <path d="M15 15l6 6"/>
        </IconBase>
    );
}

export function IconUndo(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M9 4L3 10l6 5M4 10h9a7 7 0 0 1 7 7v2"/>
        </IconBase>
    );
}

export function IconRedo(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M15 4l6 6-6 5m5-5h-9a7 7 0 0 0-7 7v2"/>
        </IconBase>
    );
}

export function IconRepeat(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3 10a6 6 0 0 1 6-6h9l-2-2m5 12a6 6 0 0 1-6 6H6l2 2M15 7l3-3M9 17l-3 3"/>
        </IconBase>
    );
}

export function IconRefresh(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M20 10a8 8 0 1 0-.8 7.2M20 4v6h-6"/>
        </IconBase>
    );
}

export function IconRotate(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M5 8a8 8 0 1 1-1 7M4 3v6h6"/>
        </IconBase>
    );
}

export function IconLock(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="5" y="10" width="14" height="11" rx="2"/>
            <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>
        </IconBase>
    );
}

export function IconUnlock(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="5" y="10" width="14" height="11" rx="2"/>
            <path d="M8 10V7a4 4 0 0 1 7.6-1.8M12 15v2"/>
        </IconBase>
    );
}

export function IconToggle(props: IconProps) {
    return <IconBase {...props}>
        <rect x="3" y="7" width="18" height="10" rx="5"/>
        <circle cx="16" cy="12" r="2" fill="currentColor" stroke="none"/>
    </IconBase>;
}

export function IconEye(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M2 12s3.7-6.4 10-6.4S22 12 22 12s-3.7 6.4-10 6.4S2 12 2 12Z"/>
            <circle cx="12" cy="12" r="2.5"/>
        </IconBase>
    );
}

export function IconEyeOff(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3 3l18 18M9 6a12 12 0 0 1 3-.4c6 0 10 6.4 10 6.4a19 19 0 0 1-3 3.5M6.2 7.6A21 21 0 0 0 2 12s4 6.4 10 6.4c1.5 0 2.9-.3 4.1-.8M10 10a2.8 2.8 0 0 0 4 4"/>
        </IconBase>
    );
}

export function IconSave(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M4 3h13l4 4v14H3V3ZM7 3v6h9V3M7 21v-8h10v8"/>
        </IconBase>
    );
}

export function IconUpload(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/>
        </IconBase>
    );
}

export function IconSend(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M2.5 10l19-7-6.2 18-4.6-7.3ZM10.7 13.7l6-6"/>
        </IconBase>
    );
}

export function IconLogOut(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M10 3H4v18h6m5-14 5 5-5 5M8 12h12"/>
        </IconBase>
    );
}

export function IconImport(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M4 4h10l5 5v11H4v-3m10-13v6h5M2 12h10m-4-4 4 4-4 4"/>
        </IconBase>
    );
}

export function IconExport(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M8 3H4v18h15v-6M11 12l9-9m-6 0h6v6"/>
        </IconBase>
    );
}

export function IconZoomIn(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="10" cy="10" r="6.6"/>
            <path d="M15 15l6 6M7 10h6m-3-3v6"/>
        </IconBase>
    );
}

export function IconZoomOut(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="10" cy="10" r="6.6"/>
            <path d="M15 15l6 6M7 10h6"/>
        </IconBase>
    );
}
