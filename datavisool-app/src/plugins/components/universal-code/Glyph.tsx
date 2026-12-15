/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

const paths = {
    code: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
    html: 'm9 5-7 7 7 7m6-14 7 7-7 7',
    play: 'M6 4.7Q6 3 7.6 3.9L20 11.2Q21.2 12 20 12.8L7.6 20.1Q6 21 6 19.3Z',
    check: 'm4 12 5 5 11-11',
    x: 'm5 5 14 14M5 19 19 5',
    rail: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm4 0v16',
    plus: 'M5 12h14M12 5v14',
    branch: 'M9 3h6v6H9zM3 15h6v6H3zM15 15h6v6h-6zM12 9v3M6 15v-3h12v3',
    box: 'M12 2 3 7v10l9 5 9-5V7L12 2Zm0 20V12M3 7l9 5 9-5m-13.5-2.5 9 5',
    db: 'M3 6a9 3.5 0 1 0 18 0 9 3.5 0 1 0-18 0v12a9 3.5 0 0 0 18 0V6M3 12a9 3.5 0 0 0 18 0',
    sliders: 'M3 6h4m4 0h10M3 18h10m4 0h4M7 4h4v4H7zM13 16h4v4h-4z',
    table: 'M3 4h18v16H3zM3 9h18M9 9v11M3 14h18',
    book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
    chevron: 'm9 6 6 6-6 6',
    down: 'm6 9 6 6 6-6',
    search: 'M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0Zm-2 5 6 6',
    expand: 'M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5',
    shrink: 'M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5',
    tick: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM8 12l3 3 5-6',
    monitor: 'M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm8 14v3m-4 0h8',
    stop: 'M7 5h10q2 0 2 2v10q0 2-2 2H7q-2 0-2-2V7q0-2 2-2Z',
    reload: 'M20 5v6h-6m6 0a8.3 8.3 0 1 0-1.3 6',
    console: 'M3 5l7 7-7 7m9 0h9',
    bolt: 'M14 2 4 14h7l-1 8 10-12h-7z',
    trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    in: 'M13 4h7v16h-7M3 12h12m-5-5 5 5-5 5',
    out: 'M11 4H4v16h7M9 12h12m-5-5 5 5-5 5',
    more: 'M5 12h.01M12 12h.01M19 12h.01',
    copy: 'M9 9h11v12H9zM5 15H3V3h11v2',
    pen: 'm4 16 13-13 4 4L8 20l-5 1zm11-11 4 4',
    warn: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 7v6m0 4v.1',
};

export type GlyphName = keyof typeof paths;
export function Glyph({name}: {name: GlyphName}) {
    return (
        <svg aria-hidden="true" className={'glyph ' + name} viewBox="0 0 24 24">
            <path d={paths[name]} strokeWidth={name === 'more' ? 3.3 : undefined} />
        </svg>
    );
}

export function Tool({
    name,
    title,
    onClick,
    disabled,
    className = '',
}: {
    name: GlyphName;
    title: string;
    onClick: React.MouseEventHandler<HTMLButtonElement>;
    disabled?: boolean;
    className?: string;
}) {
    return (
        <button
            type="button"
            className={'icon ' + className}
            aria-label={title}
            title={title}
            disabled={disabled}
            onClick={onClick}
        >
            <Glyph name={name} />
        </button>
    );
}
