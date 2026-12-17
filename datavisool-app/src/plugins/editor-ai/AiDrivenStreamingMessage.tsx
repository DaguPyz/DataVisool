/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useEffect, useRef, useState} from "react";
import ReleaseNotesMarkdown from "@/shared/components/markdown/ReleaseNotesMarkdown.tsx";

interface AiDrivenStreamingMessageProps {
    content: string;
    fallback: string;
    active: boolean;
    animateInitial?: boolean;
    onContentChange?: () => void;
    onRevealStateChange?: (revealing: boolean) => void;
}

/** 将事件批量文本平滑展开；Store 中仍保留完整原文。 */
const AiDrivenStreamingMessage = ({
    content,
    fallback,
    active,
    animateInitial = false,
    onContentChange,
    onRevealStateChange,
}: AiDrivenStreamingMessageProps) => {
    // 历史内容直接展示；当前流式消息可从空文本开始平滑展开。
    const [motion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)"));
    const [reduceMotion, setReduceMotion] = useState(motion.matches);
    const [displayedText, setDisplayedText] = useState(animateInitial && !reduceMotion ? "" : content);
    const displayedRef = useRef(displayedText);
    const lastFrameAtRef = useRef(0);
    const characterCreditRef = useRef(1);

    useEffect(() => {
        const update = () => setReduceMotion(motion.matches);
        motion.addEventListener("change", update);
        return () => motion.removeEventListener("change", update);
    }, [motion]);

    useEffect(() => {
        const current = displayedRef.current;
        if (reduceMotion || !content.startsWith(current)) {
            displayedRef.current = content;
            setDisplayedText(content);
            lastFrameAtRef.current = 0;
            characterCreditRef.current = 1;
            return;
        }
        if (current === content) return;

        // 按本批剩余文字定速，跨批次保留不足一个字的时间。只拆分新增部分，避免逐帧复制整段回复。
        const pending = Array.from(content.slice(current.length));
        const rate = active
            ? Math.max(18, Math.min(100, pending.length / 0.26), pending.length / 0.9)
            : Math.max(60, pending.length / 0.9);
        let offset = 0;
        let frameId = 0;
        const revealNextFrame = (frameAt: number) => {
            const elapsed = lastFrameAtRef.current > 0
                ? Math.min(50, Math.max(0, frameAt - lastFrameAtRef.current))
                : 16;
            lastFrameAtRef.current = frameAt;
            characterCreditRef.current += elapsed * rate / 1000;
            const end = Math.min(pending.length, offset + Math.floor(characterCreditRef.current));
            if (end > offset) {
                characterCreditRef.current -= end - offset;
                displayedRef.current += pending.slice(offset, end).join("");
                offset = end;
                setDisplayedText(displayedRef.current);
            }
            if (offset === pending.length) {
                lastFrameAtRef.current = 0;
                characterCreditRef.current = 1;
                return;
            }
            frameId = window.requestAnimationFrame(revealNextFrame);
        };
        frameId = window.requestAnimationFrame(revealNextFrame);
        return () => window.cancelAnimationFrame(frameId);
    }, [content, active, reduceMotion]);

    useEffect(() => {
        onContentChange?.();
    }, [displayedText, onContentChange]);

    const revealing = !reduceMotion && displayedText !== content && content.startsWith(displayedText);
    const renderedText = revealing ? displayedText : content;
    useEffect(() => {
        onRevealStateChange?.(revealing);
    }, [onRevealStateChange, revealing]);

    return (
        <ReleaseNotesMarkdown content={renderedText}
                              fallback={fallback}
                              embedded
                              streaming={active || revealing}/>
    );
};

export default AiDrivenStreamingMessage;
