/* Licensed under the DataVisool License. */
import {IconArrowUp, IconLoader, IconPlay} from '@datavisool/icons';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {observer} from 'mobx-react';
import type AiDrivenBarStore from './AiDrivenBarStore.ts';
import type {IAiDrivenTurn} from './thread/AiDrivenThreadTypes.ts';

export const ComposerActions = observer(({store, sending, ready, send, resume}: {
    store: AiDrivenBarStore;
    sending: boolean;
    ready: boolean;
    send(): void;
    resume(turn: IAiDrivenTurn): void;
}) => {
    const t = useDataVisoolUITranslate();
    const paused = store.pausedTurn;
    const hasText = !!store.content.trim();
    const showSend = hasText || (!store.running && !paused);
    const pending = store.stopping ? t('正在停止')
        : !store.currentRunId && (sending || store.submitting) ? t('正在提交') : '';
    const sendLabel = store.running ? t('追加要求') : t('发送');

    if (pending) return <button className="aw-action" disabled aria-label={pending} title={pending} aria-busy="true">
        <IconLoader size={17}/>
    </button>;

    return <>
        {store.running && <button className="aw-action" aria-label={t('停止')} title={t('停止')} onClick={store.stopCurrentTask}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <rect x="2" y="2" width="12" height="12" rx="2"/>
            </svg>
        </button>}
        {paused && <button className="aw-action" aria-label={t('恢复任务')} title={t('恢复任务')} onClick={() => resume(paused)}>
            <IconPlay size={16} variant="solid"/>
        </button>}
        {showSend && <button className="aw-action aw-send" aria-label={sendLabel} title={sendLabel}
            disabled={sending || store.submitting || !ready || !hasText || (!store.running && !store.selectedModel)} onClick={send}>
            <IconArrowUp size={18} strokeWidth={1.5}/>
        </button>}
    </>;
});

export function ContextUsage({used, limit, open, toggle}: {
    used: number; limit: number; open: boolean; toggle(): void;
}) {
    const t = useDataVisoolUITranslate();
    const percent = limit > 0 && Number.isFinite(used) ? Math.max(0, Math.round(used * 100 / limit)) : null;
    const text = percent === null ? '—' : percent + '%';
    const label = t('上下文') + ' ' + text;
    return <button className="aw-context" title={label} aria-label={label} aria-expanded={open} onClick={toggle}>
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
            <circle cx="9" cy="9" r="7.8" opacity=".24"/>
            {!!percent && <circle cx="9" cy="9" r="7.8" pathLength="100" strokeLinecap="round"
                transform="rotate(-90 9 9)" strokeDasharray={Math.min(percent, 100) + ' 100'}/>}
        </svg>
        {text}
    </button>;
}
