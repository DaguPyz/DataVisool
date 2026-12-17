/* Licensed under the DataVisool License. */
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {useLayoutEffect, useRef, useState, type ReactNode} from 'react';

const minChat = 360;
const minReview = 460;
const storageKey = 'AI_DRIVEN_CHAT_RATIO_V1';

function readRatio() {
    try {
        const value = Number(localStorage.getItem(storageKey));
        if (value > 0 && value < 1) return value;
    } catch { /* 本地存储不可用时采用默认布局。 */ }
}

export default function ReviewSplit({children, review}: {children: ReactNode; review: ReactNode}) {
    const t = useDataVisoolUITranslate();
    const panes = useRef<HTMLDivElement>(null);
    const chat = useRef<HTMLElement>(null);
    const drag = useRef<{pointer: number; startX: number; startWidth: number; ratio?: number}>();
    const [ratio, setRatio] = useState(readRatio);
    const [size, setSize] = useState({width: 0, chat: 0});
    const open = !!review;

    useLayoutEffect(() => {
        if (!open) return;
        const host = panes.current!;
        const main = chat.current!;
        const measure = () => setSize({width: host.clientWidth, chat: main.clientWidth});
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(host);
        observer.observe(main);
        return () => observer.disconnect();
    }, [open]);

    const maxChat = Math.max(minChat, size.width - minReview);
    const clamp = (width: number) => Math.min(maxChat, Math.max(minChat, width));
    const commit = (value?: number) => {
        setRatio(value);
        try {
            if (value === undefined) localStorage.removeItem(storageKey);
            else localStorage.setItem(storageKey, String(value));
        } catch { /* 仍保留当前工作台内的调整。 */ }
    };
    const width = open && ratio ? clamp(size.width * ratio) : undefined;
    return <div className="aw-panes" ref={panes} data-resized={width !== undefined}>
        <main ref={chat} style={{width}}>{children}</main>
        {open && <div className="aw-divider" role="separator" tabIndex={0} aria-orientation="vertical"
            aria-label={t('调整对话区宽度')} title={t('拖动调整宽度，双击恢复默认布局')}
            aria-valuemin={minChat} aria-valuemax={maxChat} aria-valuenow={clamp(size.chat)}
            onPointerDown={event => {
                if (event.button !== 0 || !event.isPrimary) return;
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                drag.current = {pointer: event.pointerId, startX: event.clientX, startWidth: chat.current!.getBoundingClientRect().width};
            }}
            onPointerMove={event => {
                const start = drag.current;
                if (start?.pointer !== event.pointerId || !event.currentTarget.hasPointerCapture(event.pointerId) || !size.width) return;
                start.ratio = clamp(start.startWidth + event.clientX - start.startX) / size.width;
                setRatio(start.ratio);
            }}
            onLostPointerCapture={event => {
                if (drag.current?.pointer !== event.pointerId) return;
                if (drag.current.ratio !== undefined) commit(drag.current.ratio);
                drag.current = undefined;
            }}
            onDoubleClick={() => commit()}
            onKeyDown={event => {
                if (!size.width) return;
                const step = event.shiftKey ? 48 : 16;
                const widths: Record<string, number> = {
                    ArrowLeft: size.chat - step, ArrowRight: size.chat + step, Home: minChat, End: maxChat,
                };
                if (event.key !== 'Enter' && !(event.key in widths)) return;
                event.preventDefault();
                commit(event.key === 'Enter' ? undefined : clamp(widths[event.key]) / size.width);
            }}/>}
        {review}
    </div>;
}
