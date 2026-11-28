/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {IconBase, type IconProps} from '../IconBase.js';

export function IconWarning(props: IconProps) {
    if (props.variant === 'solid') {
        return (
            <IconBase {...props}>
                <path d="M10.5 3.8a1.7 1.7 0 0 1 3 0l8.1 15.1a1.5 1.5 0 0 1-1.4 2.2H3.8a1.5 1.5 0 0 1-1.4-2.2ZM11 8.5v5.8h2V8.5Zm1 7.4a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4Z" fill="currentColor" stroke="none" fillRule="evenodd"/>
            </IconBase>
        );
    }
    return (
        <IconBase {...props}>
            <path d="M10.6 3.8a1.6 1.6 0 0 1 2.8 0l8 14.8a1.6 1.6 0 0 1-1.4 2.3H4a1.6 1.6 0 0 1-1.4-2.3ZM12 9v4.5"/>
            <circle cx="12" cy="17" r="1" fill="currentColor" stroke="none" fillRule="evenodd"/>
        </IconBase>
    );
}

export function IconBrain(props: IconProps) {
    if (props.variant === 'solid') {
        return (
            <IconBase {...props}>
                <path d="M10.9 3.5c-1.8-2.4-5.3-.8-5.7 2C2.3 6.1 2 9.3 3 10.6c-2 2.4-1.4 5.7 1.2 6.7.3 3.6 4.7 5.3 6.7 2.8V3.5Zm-5 4.8c2.6 0 3.7 1.9 3.6 3.6H7.8c0-.9-.5-1.9-1.9-1.9Zm-.6 7.5c1.2-.1 1.8-.6 2-1.8l1.6.4c-.4 2-1.8 3-3.5 3Zm7.8-12.3c1.8-2.4 5.3-.8 5.7 2 2.9.6 3.2 3.8 2.2 5.1 2 2.4 1.4 5.7-1.2 6.7-.3 3.6-4.7 5.3-6.7 2.8Zm5 4.8V10c-1.4 0-1.9 1-1.9 1.9h-1.7c-.1-1.7 1-3.6 3.6-3.6Zm.6 7.5-.1 1.6c-1.7 0-3.1-1-3.5-3l1.6-.4c.2 1.2.8 1.7 2 1.8Z" fill="currentColor" stroke="none" fillRule="evenodd"/>
            </IconBase>
        );
    }
    return (
        <IconBase {...props}>
            <path d="M11.8 5c-1-3.4-5.2-3-5.9.5C3 6 2.5 8.6 3.4 10.5c-2 2.1-1.6 5.4.8 6.5.1 3.6 4.8 5.7 7.6 2.4ZM12.2 5c1-3.4 5.2-3 5.9.5 2.9.5 3.4 3.1 2.5 5 2 2.1 1.6 5.4-.8 6.5-.1 3.6-4.8 5.7-7.6 2.4ZM6.4 9c2 0 2.8 1.3 2.8 2.7m-4.5 4.9c2 0 3.2-1 3.4-2.4m9.5-5.2c-2 0-2.8 1.3-2.8 2.7m4.5 4.9c-2 0-3.2-1-3.4-2.4"/>
        </IconBase>
    );
}

export function IconHeadset(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3.5 14V11a8.5 8.5 0 0 1 17 0v5a4 4 0 0 1-4 4h-2"/>
            <rect x="3" y="10.5" width="4.5" height="7" rx="1.5"/>
            <rect x="16.5" y="10.5" width="4.5" height="7" rx="1.5"/>
        </IconBase>
    );
}

export function IconMail(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="2.5" y="4.5" width="19" height="15" rx="2"/>
            <path d="M3.5 6l8.5 6.5L20.5 6"/>
        </IconBase>
    );
}

export function IconMessage(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3 4.5h18v12H9L4 21v-4.5H3ZM7 9h10m-10 3.5h6"/>
        </IconBase>
    );
}

export function IconChat(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M21 10.8c0 4.4-4 7.5-9.2 7.5-1.2 0-2.3-.1-3.5-.5L3 20l1.4-4.6A6.9 6.9 0 0 1 3 10.8c0-4.3 4.1-7.5 9-7.5s9 3.2 9 7.5Z"/>
            <circle cx="8" cy="10.8" r="1" fill="currentColor" stroke="none" fillRule="evenodd"/>
            <circle cx="12" cy="10.8" r="1" fill="currentColor" stroke="none" fillRule="evenodd"/>
            <circle cx="16" cy="10.8" r="1" fill="currentColor" stroke="none" fillRule="evenodd"/>
        </IconBase>
    );
}

export function IconShapes(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="7" cy="7" r="3.5"/>
            <path d="M13 10l4-7 4 7Z"/>
            <rect x="4" y="14" width="6" height="6" rx="0.8"/>
            <path d="M13.5 17.5l3.5-3.5 3.5 3.5L17 21Z"/>
        </IconBase>
    );
}

export function IconContact(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="3" y="3" width="18" height="18" rx="2"/>
            <circle cx="12" cy="9" r="2.8"/>
            <path d="M6.5 17c.5-2.5 2.3-4 5.5-4s5 1.5 5.5 4"/>
        </IconBase>
    );
}

export function IconUsers(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="9" cy="8" r="3.5"/>
            <path d="M2.5 20v-2c0-2.8 2.4-4.7 6.5-4.7s6.5 1.9 6.5 4.7v2M16 4.8a3.2 3.2 0 0 1 0 6.4m1.5 2.5c2.4.4 4 2 4 4.3v2"/>
        </IconBase>
    );
}

export function IconUser(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="12" cy="7.5" r="4"/>
            <path d="M4 21v-2.3c0-3.5 3.1-5.6 8-5.6s8 2.1 8 5.6V21"/>
        </IconBase>
    );
}

export function IconHandset(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M4 3.5l3.5-1 3 5.5-2.3 2.2a14.4 14.4 0 0 0 5.5 5.5l2.3-2.3 5.5 3-1 3.5c-.3 1-1.4 1.6-2.7 1.3C10 19.4 4.6 14 2.7 6.2 2.5 4.9 3 3.8 4 3.5Z"/>
        </IconBase>
    );
}

export function IconPuzzle(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3.5 7.5h5V6a2.7 2.7 0 1 1 5.4 0v1.5H18V12h1.4a2.7 2.7 0 1 1 0 5.4H18V21h-5v-1.7a2.5 2.5 0 0 0-5 0V21H3.5Z"/>
        </IconBase>
    );
}

export function IconWrench(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M20 4l-4 4-2.5-2.5 4-4a6 6 0 0 0-7.3 7.8l-7 7a2.5 2.5 0 0 0 3.5 3.5l7-7A6 6 0 0 0 21 5Z"/>
        </IconBase>
    );
}

export function IconSettings(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M10 3h4l.6 2.5 1.5.8 2.5-.7 2 3.5-1.9 1.8v2.2l1.9 1.8-2 3.5-2.5-.7-1.5.8L14 21h-4l-.6-2.5-1.5-.8-2.5.7-2-3.5 1.9-1.8v-2.2L3.4 9.1l2-3.5 2.5.7 1.5-.8Z"/>
            <circle cx="12" cy="12" r="3"/>
        </IconBase>
    );
}

export function IconControls(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M4 7h8m5 0h3M4 17h3m5 0h8"/>
            <circle cx="14.5" cy="7" r="2.5"/>
            <circle cx="9.5" cy="17" r="2.5"/>
        </IconBase>
    );
}

export function IconVerticalControls(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M7 3v9m0 5v4m10-18v3m0 5v10"/>
            <circle cx="7" cy="14.5" r="2.5"/>
            <circle cx="17" cy="8.5" r="2.5"/>
        </IconBase>
    );
}

export function IconShield(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M12 2.5c2.6 2 5.7 3 8.5 3v6c0 5-3.5 8.3-8.5 10.3-5-2-8.5-5.3-8.5-10.3v-6c2.8 0 5.9-1 8.5-3ZM8.5 12l2.5 2.5 4.8-5"/>
        </IconBase>
    );
}

export function IconStar(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M12 2.5l2.9 6.1 6.7.9-4.9 4.8 1.2 6.7-5.9-3.2L6.1 21l1.2-6.7-4.9-4.8 6.7-.9Z"/>
        </IconBase>
    );
}

export function IconTag(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M3 3h9l9 9-9 9-9-9Z"/>
            <circle cx="7.7" cy="7.7" r="1.4"/>
        </IconBase>
    );
}

export function IconToolbox(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="2.5" y="7.5" width="19" height="13" rx="1.6"/>
            <path d="M8 7V4h8v3M3 12c5 2 13 2 18 0m-11 .5h4v3h-4Z"/>
        </IconBase>
    );
}
