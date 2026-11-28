/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {SVGProps} from 'react';

export interface IconProps extends SVGProps<SVGSVGElement> {
    size?: number | string;
    title?: string;
    variant?: 'outline' | 'solid';
}

/** A single SVG element inherits its surrounding text color and font size. */
export function IconBase({size = '1em', title, className, children, variant: _variant, ...props}: IconProps) {
    const labelled = Boolean(title || props['aria-label'] || props['aria-labelledby']);
    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            focusable="false"
            aria-hidden={labelled ? undefined : true}
            role={labelled ? 'img' : undefined}
            className={className ? `datavisool-icon ${className}` : 'datavisool-icon'}
            {...props}
        >
            {title && <title>{title}</title>}
            {children}
        </svg>
    );
}
