/* Licensed under the DataVisool License. */
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {useEffect, useRef, useState} from 'react';
import {observer} from 'mobx-react';
import ReleaseNotesMarkdown from '@/shared/components/markdown/ReleaseNotesMarkdown.tsx';
import type AiDrivenBarStore from './AiDrivenBarStore.ts';
import type {AiDrivenProgressTerminalStore} from './AiDrivenProgressTerminalStore.ts';
import type {IAiDrivenTurn} from './thread/AiDrivenThreadTypes.ts';
import AiDrivenInlineInteraction from './AiDrivenInlineInteraction.tsx';
import {humanizeAiDrivenToolNames} from './AiDrivenActivityPresentation.ts';
import './AiDrivenProgressTerminal.less';

function Operation({name, duration, payload}: {name: unknown; duration?: number; payload: unknown}) {
    return <details><summary>{humanizeAiDrivenToolNames(String(name || '执行操作'))}
        {duration != null && <> · {Math.max(0,duration / 1000).toFixed(1)} 秒</>}</summary>
        <pre>{JSON.stringify(payload, null, 2)}</pre></details>;
}
const HistoryTurn = observer(({store, turn, fork, resume}: {
    store: AiDrivenBarStore; turn: IAiDrivenTurn; fork(id: string): void; resume(turn: IAiDrivenTurn): void;
}) => {
    const t = useDataVisoolUITranslate();
    const history = store.historyStore;
    const id = turn.turnId;
    const live = store.running && store.currentTurnId === id;
    const items = history.itemsByTurn[id] ?? [];
    const replies = new Map(items.filter(item => item.itemType === 'toolCall' && 'result' in item.payload)
        .map(item => [item.payload.requestId, item]));
    const calls = new Set(items.filter(item => item.itemType === 'toolCall' && 'arguments' in item.payload)
        .map(item => item.payload.requestId));
    useEffect(() => { if (!live) void history.loadItems(id,true); },[id,history,live,turn.status]);
    return <>
        <div className="aw-user">{String(items.find(item => item.itemType === 'userMessage')?.payload.text || turn.inputSummary)}</div>
        {!live && items.map(({itemId,itemType,payload,createdAt,updatedAt}) => {
            if (itemType === 'agentMessage') return <article key={itemId}>
                <ReleaseNotesMarkdown fallback="" embedded content={String(payload.text || '')}/>
                <button disabled={store.running} onClick={() => fork(itemId)}>{t('从此处分叉')}</button></article>;
            if (itemType === 'error') return <p role="alert" key={itemId}>{String(payload.message || '任务失败')}</p>;
            if (itemType === 'userMessage') return payload.steer === true
                ? <div key={itemId} className="aw-user">{String(payload.text || '')}</div> : null;
            if (itemType === 'plan' && Array.isArray(payload.steps)) return <details key={itemId}>
                <summary>{t('任务计划')} · {payload.steps.filter(step => step.status === 'completed').length} / {payload.steps.length}</summary>
                {payload.steps.map(({step,status},index) => <p key={index}>
                    {status === 'completed' ? '✓' : status === 'pending' ? '○' : '◉'}　{step}</p>)}</details>;
            if (itemType === 'toolCall' && payload.requestId && calls.has(payload.requestId)) {
                if ('result' in payload) return null;
                const reply = replies.get(payload.requestId);
                return <Operation key={itemId} name={payload.name} payload={{...payload,...reply?.payload}}
                    duration={reply && reply.updatedAt - createdAt}/>;
            }
            return <Operation key={itemId} name={payload.toolName ?? payload.name ?? payload.kind ?? payload.explanation ?? itemType}
                duration={Number(payload.durationMs ?? updatedAt-createdAt) || undefined} payload={payload}/>;
        })}
        {history.itemErrorsByTurn[id] && <button onClick={() => history.loadItems(id,true)}>{t('重新加载回复')}</button>}
        {history.nextItemCursorByTurn[id] != null && <button onClick={() => history.loadItems(id)}>{t('更多记录')}</button>}
        {!live && ['interrupted','budgetExhausted'].includes(turn.status) && turn.recoverable !== false &&
            <button className="aw-primary" disabled={store.running} onClick={() => resume(turn)}>
                {turn.status === 'budgetExhausted' ? t('增加预算并继续') : t('恢复任务')}</button>}
    </>;
});

export const AgentConversation = observer(({store, terminal, fork, resume}: {
    store: AiDrivenBarStore; terminal: AiDrivenProgressTerminalStore;
    fork(id: string): void; resume(turn: IAiDrivenTurn): void;
}) => {
    const area = useRef<HTMLDivElement>(null);
    const follow = useRef(true);
    const t = useDataVisoolUITranslate();
    const history = store.historyStore;
    const [now, tick] = useState(Date.now);
    useEffect(() => {
        if (!store.running) return;
        const timer = setInterval(() => tick(Date.now()),1000);
        return () => clearInterval(timer);
    },[store.running]);
    useEffect(() => {
        const element = area.current!;
        follow.current = true;
        const resize = new ResizeObserver(() => { if (follow.current) element.scrollTop = element.scrollHeight; });
        resize.observe(element.firstElementChild!);
        return () => resize.disconnect();
    },[history.threadId]);
    const live = store.running && store.currentThreadId === store.threadStore.selectedThreadId;
    return <div className="aw-messages" ref={area} onScroll={e => {
        const el = e.currentTarget;
        follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    }}><div>
        {!history.turns.length && !live && !history.loadingTurns && <div className="aw-empty"><h2>{t('想在画布上做什么？')}</h2>
            <span>{t('描述整屏设计，或用 @ 选中要调整的组件。')}</span></div>}
        {history.turnErrorMessage && <button onClick={() => history.loadTurns(true)}>{t('重新加载会话')}</button>}
        {history.hasMoreTurns && <button onClick={() => history.loadTurns()}>{t('更早的消息')}</button>}
        {[...history.turns].sort((a,b) => a.turnSequence-b.turnSequence).map(turn =>
            <HistoryTurn key={turn.turnId} turn={turn} store={store} fork={fork} resume={resume}/>)}
        {live && <>
            {store.liveInputs.map((text,index) => index === 0 && history.turns.some(turn => turn.turnId === store.currentTurnId)
                ? null : <div className="aw-user" key={index}>{text}</div>)}
            <strong className="aw-status">{terminal.pendingInlineInteraction ? t('等待回复') : t('正在执行')} · {Math.max(0,Math.floor((now-terminal.runStartedAt)/1000))} 秒</strong>
            {terminal.planSteps.map((step,index) => <p className="aw-step" key={index}>
                {step.status === 'completed' ? '✓' : step.status === 'inProgress' ? '◉' : '○'}　{step.step}</p>)}
            {terminal.timelineItems.filter(item => ['toolCall','canvasOperation'].includes(item.type)).map(item =>
                <Operation key={item.id} name={item.payload.toolName ?? item.payload.name ?? item.type} payload={item.payload}
                    duration={item.updatedAt-item.createdAt}/>)}
            {terminal.agentMessages.map(message => <article key={message.id}><ReleaseNotesMarkdown content={message.text} fallback="" embedded streaming/></article>)}
            {terminal.runNotice && <p>{terminal.runNotice.message}</p>}
            {terminal.pendingInlineInteraction && <AiDrivenInlineInteraction key={store.currentTurnId} interaction={terminal.pendingInlineInteraction}
                onComplete={terminal.completeInlineInteraction}/>}
        </>}
        {!live && terminal.runResult?.status === 'failed' && <p role="alert">{terminal.runResult.message}</p>}
    </div></div>;
});
