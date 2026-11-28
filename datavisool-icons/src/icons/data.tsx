/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {IconBase, type IconProps} from '../IconBase.js';

export function IconData(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="3" y="4" width="18" height="16" rx="2"/>
            <path d="M3 9h18M9 9v11m-6-6h18"/>
        </IconBase>
    );
}

export function IconDatabase(props: IconProps) {
    return (
        <IconBase {...props}>
            <ellipse cx="12" cy="5.5" rx="8" ry="3"/>
            <path d="M4 5.5V18c0 1.8 3.6 3.2 8 3.2s8-1.4 8-3.2V5.5M4 12c0 1.8 3.6 3.2 8 3.2s8-1.4 8-3.2"/>
        </IconBase>
    );
}

export function IconServer(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="3" y="3" width="18" height="7" rx="1.6"/>
            <rect x="3" y="14" width="18" height="7" rx="1.6"/>
            <path d="M7 6.5h.1m2.9 0h.1M7 17.5h.1m2.9 0h.1"/>
        </IconBase>
    );
}

export function IconDatabaseSettings(props: IconProps) {
    return (
        <IconBase {...props}>
            <ellipse cx="10" cy="5" rx="7" ry="2.7"/>
            <path d="M3 5v12c0 1.5 3.1 2.7 7 2.7m7-14.7v4M3 11c0 1.5 3.1 2.7 7 2.7"/>
            <circle cx="17" cy="16.5" r="3"/>
            <path d="M17 11.5v1m0 8v1m-5-5h1m8 0h1m-8.5-3.5.8.8m5.4 5.4.8.8m0-7-.8.8m-5.4 5.4-.8.8"/>
        </IconBase>
    );
}

export function IconDatabaseHistory(props: IconProps) {
    return (
        <IconBase {...props}>
            <ellipse cx="10" cy="5" rx="7.5" ry="2.7"/>
            <path d="M2.5 5v12c0 1.7 3.4 3 7.5 3m7.5-15v3M2.5 11c0 1.7 3.4 3 7.5 3"/>
            <circle cx="16.5" cy="16.5" r="5"/>
            <path d="M16.5 13.5v3.3l2 1"/>
        </IconBase>
    );
}

export function IconChartScreen(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="2.5" y="3.5" width="19" height="14" rx="1.5"/>
            <path d="M12 17.5v3m-4 .5h8M6 13l4-4 3 2 4.5-4.5"/>
        </IconBase>
    );
}

export function IconPieChart(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M11 3a9 9 0 1 0 10 10H11ZM14 2.7V10h7.3A8.5 8.5 0 0 0 14 2.7Z"/>
        </IconBase>
    );
}

export function IconFilter(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3 4h18l-7 8v6l-4 2v-8Z"/>
        </IconBase>
    );
}

export function IconSliders(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M4 5h6m4 0h6M4 12h11m4 0h1M4 19h3m4 0h9"/>
            <circle cx="12" cy="5" r="2"/>
            <circle cx="17" cy="12" r="2"/>
            <circle cx="9" cy="19" r="2"/>
        </IconBase>
    );
}

export function IconCategories(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="3" y="3" width="7" height="7" rx="1.2"/>
            <rect x="14" y="3" width="7" height="7" rx="1.2"/>
            <rect x="3" y="14" width="7" height="7" rx="1.2"/>
            <path d="M14 15h7m-7 4h5"/>
        </IconBase>
    );
}

export function IconCode(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M8 6l-6 6 6 6m8-12 6 6-6 6m-3-15-2 18"/>
        </IconBase>
    );
}

export function IconBraces(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M8 3H6v5c0 2-1.3 3.3-3 4 1.7.7 3 2 3 4v5h2m8-18h2v5c0 2 1.3 3.3 3 4-1.7.7-3 2-3 4v5h-2"/>
        </IconBase>
    );
}

export function IconTerminal(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="2.5" y="4" width="19" height="16" rx="2"/>
            <path d="M6 8.5l3.5 3.5L6 15.5m6.5 0h4"/>
        </IconBase>
    );
}

export function IconApi(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M8 5H6v4l-3 3 3 3v4h2m8-14h2v4l3 3-3 3v4h-2m-5-4 2-6"/>
        </IconBase>
    );
}

export function IconCodeFile(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M4.5 2.5H14l5.5 5.5v13.5h-15ZM14 3v5h5m-10 4-2 2.5 2 2.5m5-5 2 2.5-2 2.5"/>
        </IconBase>
    );
}

export function IconTextFile(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M5 2.5h9l5 5.5v13.5H5ZM14 3v5h5M8 12h8m-8 4h6"/>
        </IconBase>
    );
}

export function IconFolder(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3 5a1.5 1.5 0 0 1 1.5-1.5h5l2.5 3H20c1 0 1.5.6 1.5 1.5v11H3Z"/>
        </IconBase>
    );
}

export function IconFolderOpen(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3 18V4h6l3 3h7v2M5.5 10.5H22L19 20H3Z"/>
        </IconBase>
    );
}

export function IconHardDrive(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M5.5 4h13l3 11v5h-19v-5ZM3 15h18m-6 2.5h3"/>
        </IconBase>
    );
}

export function IconMemoryCard(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M6 3h9l4 4v14H5V4ZM8 4v4m3-4v4m3-4v4M8 16h8"/>
        </IconBase>
    );
}

export function IconBrowser(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="2.5" y="3.5" width="19" height="17" rx="2"/>
            <path d="M2.5 8.5h19m-16-2.4h.1m2.5 0h.1"/>
        </IconBase>
    );
}

export function IconMonitor(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="2.5" y="3.5" width="19" height="13.5" rx="1.6"/>
            <path d="M12 17v3.5m-5 0h10"/>
        </IconBase>
    );
}

export function IconPhone(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="6.5" y="2" width="11" height="20" rx="2.3"/>
            <path d="M10 4.5h4m-3 14.7h2"/>
        </IconBase>
    );
}

export function IconKeyboard(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="2" y="5" width="20" height="14" rx="2"/>
            <path d="M5.5 9h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M7 12h.2m3.8 0h.2m3.8 0h.2m-7 3h7.4"/>
        </IconBase>
    );
}

export function IconCommand(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M8.5 8.5h7v7h-7Zm0 0H6A2.5 2.5 0 1 1 8.5 6Zm7 0V6A2.5 2.5 0 1 1 18 8.5Zm0 7H18a2.5 2.5 0 1 1-2.5 2.5Zm-7 0V18A2.5 2.5 0 1 1 6 15.5Z"/>
        </IconBase>
    );
}

export function IconUploadComputer(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M4 15V4h16v11M2 18h20l-1 2H3ZM12 15V7m-3.3 3.3L12 7l3.3 3.3"/>
        </IconBase>
    );
}
