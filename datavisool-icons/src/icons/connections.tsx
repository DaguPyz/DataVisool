/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {IconBase, type IconProps} from '../IconBase.js';

export function IconAddChild(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="3" y="3" width="6" height="6" rx="1.2"/>
            <path d="M6 9v5a3 3 0 0 0 3 3h3m5-5v9m-4.5-4.5h9"/>
        </IconBase>
    );
}

export function IconWorkflow(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="3" y="3" width="8" height="6" rx="1.5"/>
            <rect x="13" y="15" width="8" height="6" rx="1.5"/>
            <path d="M7 9v6a3 3 0 0 0 3 3h3m4-6V8h-3"/>
        </IconBase>
    );
}

export function IconHierarchy(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="8.5" y="2.5" width="7" height="5" rx="1"/>
            <rect x="2" y="16.5" width="6.5" height="5" rx="1"/>
            <rect x="15.5" y="16.5" width="6.5" height="5" rx="1"/>
            <path d="M12 7.5V12H5.3v4.5M12 12h6.8v4.5"/>
        </IconBase>
    );
}

export function IconBranch(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="6.5" cy="5" r="2.5"/>
            <circle cx="17.5" cy="5" r="2.5"/>
            <circle cx="6.5" cy="19" r="2.5"/>
            <path d="M6.5 7.5v9m0-1c2.5-4.5 11-1.8 11-8"/>
        </IconBase>
    );
}

export function IconPlug(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M9 3v4m6-4v4M6 7h12v3a6 6 0 0 1-12 0ZM12 16v2a3 3 0 0 1-3 3H7"/>
        </IconBase>
    );
}

export function IconNode(props: IconProps) {
    return (
        <IconBase {...props}>
            <circle cx="12" cy="12" r="3.5"/>
            <circle cx="4.5" cy="5" r="2"/>
            <circle cx="19.5" cy="5" r="2"/>
            <circle cx="12" cy="20.5" r="1.5"/>
            <path d="M6 6.5l3.4 3m8.6-3-3.4 3M12 15.5V19"/>
        </IconBase>
    );
}

export function IconNetwork(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="2" y="9" width="6" height="6" rx="1.4"/>
            <rect x="16" y="2.5" width="6" height="6" rx="1.4"/>
            <rect x="16" y="15.5" width="6" height="6" rx="1.4"/>
            <path d="M8 12h3.5m0 0V5.5H16M11.5 12v6.5H16"/>
        </IconBase>
    );
}

export function IconLink(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M9 14.8l-1 1a3.8 3.8 0 0 1-5.4-5.4l4-4a3.8 3.8 0 0 1 5.4 0m0 11.2a3.8 3.8 0 0 0 5.4 0l4-4A3.8 3.8 0 0 0 16 8.2l-1 .9M8.5 15.5l7-7"/>
        </IconBase>
    );
}

export function IconLinkedNodes(props: IconProps) {
    return (
        <IconBase {...props}>
            <rect x="2.5" y="9" width="6" height="6" rx="1.5"/>
            <rect x="15.5" y="9" width="6" height="6" rx="1.5"/>
            <path d="M8.5 12h7"/>
        </IconBase>
    );
}

export function IconUnlink(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M6 9l-2 2a4 4 0 0 0 5.7 5.7l2-2m.6-5.5 2-2A4 4 0 0 1 20 13l-2 2M3 3l3 3m3-4 1 3m9 13 2 3m-6-2v3"/>
        </IconBase>
    );
}

export function IconDetach(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M7 3H3v18h4M7 12h14m-5-5 5 5-5 5"/>
        </IconBase>
    );
}

export function IconLinkTarget(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M4 13V5h8m-7 7 7-7M13 12l2-2a3.6 3.6 0 0 1 5 5l-5 5a3.6 3.6 0 0 1-5-5l1-1"/>
        </IconBase>
    );
}

export function IconLoop(props: IconProps) {
    return (
        <IconBase {...props}>
            <path d="M4.5 13.5a7.5 7.5 0 1 1 4 5.4M3 11l1.5 3.5L8 13"/>
        </IconBase>
    );
}
