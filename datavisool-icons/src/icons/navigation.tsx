/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {IconBase, type IconProps} from '../IconBase.js';

export function IconArrowDown(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M12 3v17m-7-7 7 7 7-7"/>
        </IconBase>
    );
}

export function IconArrowLeft(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M21 12H4m7-7-7 7 7 7"/>
        </IconBase>
    );
}

export function IconArrowRight(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3 12h17m-7-7 7 7-7 7"/>
        </IconBase>
    );
}

export function IconArrowUp(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M12 21V4m-7 7 7-7 7 7"/>
        </IconBase>
    );
}

export function IconChevronUp(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M5.5 15l6.5-6.5 6.5 6.5"/>
        </IconBase>
    );
}

export function IconReturn(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M9 5l-6 6 6 6m-6-6h12a5 5 0 0 1 5 5v3"/>
        </IconBase>
    );
}

export function IconBringToFront(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M4 3h16M12 20V7m-5 5 5-5 5 5"/>
        </IconBase>
    );
}

export function IconSendToBack(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M4 21h16M12 4v13m-5-5 5 5 5-5"/>
        </IconBase>
    );
}

export function IconEllipsis(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="4.5" cy="12" r="1.6" fill="currentColor" stroke="none" fillRule="evenodd"/>
            <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" fillRule="evenodd"/>
            <circle cx="19.5" cy="12" r="1.6" fill="currentColor" stroke="none" fillRule="evenodd"/>
        </IconBase>
    );
}

export function IconEllipsisCircle(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="12" cy="12" r="9"/>
            <circle cx="7.5" cy="12" r="1" fill="currentColor" stroke="none" fillRule="evenodd"/>
            <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" fillRule="evenodd"/>
            <circle cx="16.5" cy="12" r="1" fill="currentColor" stroke="none" fillRule="evenodd"/>
        </IconBase>
    );
}

export function IconMenu(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3 5.5h18M3 12h18M3 18.5h18"/>
        </IconBase>
    );
}

export function IconHome(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M2.5 11l9.5-8 9.5 8M5 10v10h5v-6h4v6h5V10"/>
        </IconBase>
    );
}

export function IconDashboard(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3 18v-3a9 9 0 1 1 18 0v3ZM6 12l1.5 1M11 7v2m5-1 1 1m-5 6 4-4"/>
            <circle cx="12" cy="15.5" r="1"/>
        </IconBase>
    );
}

export function IconList(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M8 5h12M8 12h12M8 19h12"/>
            <circle cx="3.5" cy="5" r="1.2" fill="currentColor" stroke="none" fillRule="evenodd"/>
            <circle cx="3.5" cy="12" r="1.2" fill="currentColor" stroke="none" fillRule="evenodd"/>
            <circle cx="3.5" cy="19" r="1.2" fill="currentColor" stroke="none" fillRule="evenodd"/>
        </IconBase>
    );
}

export function IconBookOpen(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M2.5 4c4.5-.8 7.4.1 9.5 2 2.1-1.9 5-2.8 9.5-2v14c-4.2-.8-7.2-.3-9.5 2-2.3-2.3-5.3-2.8-9.5-2ZM12 6v14"/>
        </IconBase>
    );
}

export function IconHistory(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3 4v5h5M4 9a8.5 8.5 0 1 1-.5 6M12 7v5l3.5 2"/>
        </IconBase>
    );
}

export function IconHelp(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="12" cy="12" r="9"/>
            <path d="M9.5 9a2.6 2.6 0 0 1 5.1.5c0 2-2.6 2.3-2.6 4.3"/>
            <circle cx="12" cy="17" r="1" fill="currentColor" stroke="none" fillRule="evenodd"/>
        </IconBase>
    );
}

export function IconClock(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="12" cy="12" r="9"/>
            <path d="M12 6.5V12l4 2.5"/>
        </IconBase>
    );
}

export function IconStopwatch(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="12" cy="14" r="7.5"/>
            <path d="M9.5 2h5M12 2v4m5.5 1.7L20 5m-8 9 3-3"/>
        </IconBase>
    );
}

export function IconCalendar(props: IconProps) {
    return <IconBase {...props}>
        <rect x="3" y="5" width="18" height="16" rx="2"/>
        <path d="M8 3v4m8-4v4M3 10h18M8 15h2m4 0h2"/>
    </IconBase>;
}

export function IconBell(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M4 17l2-3V9a6 6 0 0 1 12 0v5l2 3ZM10 20a2.5 2.5 0 0 0 4 0"/>
        </IconBase>
    );
}

export function IconSort(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M4 5h15M4 10h10M4 15h5m9-5v10m-3-3 3 3 3-3"/>
        </IconBase>
    );
}

export function IconSwap(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3 7h17l-4-4m5 14H4l4 4"/>
        </IconBase>
    );
}
