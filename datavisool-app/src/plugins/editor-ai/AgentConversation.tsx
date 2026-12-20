/* Licensed under the DataVisool License. */
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {useCallback, useEffect, useRef, useState} from 'react';
import {observer} from 'mobx-react';
import ReleaseNotesMarkdown from '@/shared/components/markdown/ReleaseNotesMarkdown.tsx';
import type AiDrivenBarStore from './AiDrivenBarStore.ts';
import type {AiDrivenProgressTerminalStore, IAiDrivenAgentMessageItem} from './AiDrivenProgressTerminalStore.ts';
import type {IAiDrivenTurn} from './thread/AiDrivenThreadTypes.ts';
import AiDrivenInlineInteraction from './AiDrivenInlineInteraction.tsx';
import AiDrivenStreamingMessage from './AiDrivenStreamingMessage.tsx';
import {toolPresentation} from './AiDrivenActivityPresentation.ts';
import './AiDrivenProgressTerminal.less';

function Operation({name, duration, payload}: {name: unknown; duration?: number; payload: Record<string, unknown>}) {
    const title = toolPresentation(payload)?.title ?? String(name || '执行操作');
    return <details><summary>{title}
        {duration != null && <> · {Math.max(0,duration / 1000).toFixed(1)} 秒</>}</summary>
        <pre>{JSON.stringify(payload, null, 2)}</pre></details>;
}

// 每次只挂载一个逐字输出组件，同批返回的多条回复按顺序展示。
function Replies({messages, initial, active, historyReady, onDrained}: {
    messages: IAiDrivenAgentMessageItem[];
    initial: IAiDrivenAgentMessageItem[];
    active: boolean;
    historyReady: boolean;
    onDrained(): void;
}) {
    const [shown, setShown] = useState(() => new Set(initial.filter(item => item.status === 'completed').map(item => item.id)));
    const index = messages.findIndex(item => !shown.has(item.id));
    const current = messages[index];
    const last = index === messages.length - 1;
    const advance = useCallback((revealing: boolean) => {
        if (revealing || !current) return;
        if (!last) setShown(ids => new Set(ids).add(current.id));
        else if (historyReady) onDrained();
    }, [current, last, historyReady, onDrained]);
    useEffect(() => {
        if (!current && historyReady) onDrained();
    }, [current, historyReady, onDrained]);
    return <>
        {messages.slice(0, current ? index : messages.length).map(message => <article key={message.id}>
            <ReleaseNotesMarkdown content={message.text} fallback="" embedded/>
        </article>)}
        {current && <article key={current.id}>
            <AiDrivenStreamingMessage content={current.text} fallback="" active={active && last && current.status === 'inProgress'}
                animateInitial={!initial.some(item => item.id === current.id)} onRevealStateChange={advance}/>
        </article>}
    </>;
}

const HistoryTurn = observer(({store, turn, fork, resume, finishing}: {
    finishing: boolean;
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
        {!live && !finishing && items.map(({itemId,itemType,payload,createdAt,updatedAt}) => {
            if (itemType === 'agentMessage') return <article key={itemId}>
                <ReleaseNotesMarkdown fallback="" embedded content={String(payload.text || '')}/>
                <button disabled={store.running} onClick={() => fork(itemId)}>{t('从此处分叉')}</button></article>;
            if (itemType === 'error') return <p role="alert" key={itemId}>{String(payload.message || '任务失败')}</p>;
            if (itemType === 'userMessage') return payload.steer === true
                ? <div key={itemId} className="aw-user">{String(payload.text || '')}</div> : null;
            if (itemType === 'plan' && Array.isArray(payload.steps)) return <details key={itemId}>
                <summary>{t('任务计划')} · {payload.steps.filter(step => step.status === 'completed').length} / {payload.steps.length}</summary>
                {payload.steps.map(({step,status},index) => <p key={index}>
                    {status === 'completed' ? '✓' : status === 'pending' ? '○' : '◉'}&emsp;{step}</p>)}</details>;
            if (itemType === 'toolCall' && payload.requestId && calls.has(payload.requestId)) {
                if ('result' in payload) return null;
                const reply = replies.get(payload.requestId);
                return <Operation key={itemId} name={payload.name} payload={{...payload,...reply?.payload}}
                    duration={reply && reply.updatedAt - createdAt}/>;
            }
            return <Operation key={itemId} name={payload.toolName ?? payload.name ?? payload.operationType ?? payload.kind ?? payload.explanation ?? itemType}
                duration={Number(payload.durationMs ?? updatedAt-createdAt) || undefined} payload={payload}/>;
        })}
        {history.itemErrorsByTurn[id] && <button onClick={() => history.loadItems(id,true)}>{t('重新加载回复')}</button>}
        {history.nextItemCursorByTurn[id] != null && <button onClick={() => history.loadItems(id)}>{t('更多记录')}</button>}
        {!live && store.pausedTurn?.turnId !== id && ['interrupted','budgetExhausted'].includes(turn.status) && turn.recoverable !== false &&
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
    const [initial, setInitial] = useState(() => terminal.agentMessages.slice());
    const [lastTurn, setLastTurn] = useState('');
    const onDrained = useCallback(() => setLastTurn(''), []);
    const live = store.running && store.currentThreadId === store.threadStore.selectedThreadId;
    const liveTurn = live ? store.currentTurnId : '';
    useEffect(() => {
        if (live || terminal.runResult?.status !== 'completed') setLastTurn(liveTurn);
        // 恢复同一回合时，已有消息直接显示，只展开恢复后的新内容。
        if (live && !store.currentRunId) setInitial(terminal.agentMessages.slice());
    }, [live, liveTurn, store.currentRunId, terminal, terminal.runResult?.status]);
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
    // 任务完成后后台加载历史，最后一批仍在原位置打完，避免切换视图时整段跳出。
    const finishing = !store.running && !!lastTurn && terminal.runResult?.status === 'completed';
    const outputTurn = liveTurn || (finishing ? lastTurn : '');
    const messages = terminal.agentMessages.slice();
    if (finishing) {
        // 状态接口可能先于最后一批事件返回。历史和流式消息共用同一 itemId。
        const saved = history.itemsByTurn[lastTurn]?.filter(item => item.itemType === 'agentMessage' && item.status === 'completed').at(-1);
        if (saved) {
            const final = {id:saved.itemId, text:String(saved.payload.text ?? ''), status:'completed' as const, truncated:false};
            const index = messages.findIndex(message => message.id === final.id);
            if (index < 0) messages.push(final);
            else messages[index] = final;
        }
    }
    const working = !store.stopping && terminal.runState === 'running' && !terminal.pendingInlineInteraction;
    return <div className="aw-messages" ref={area} onScroll={e => {
        const el = e.currentTarget;
        follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    }}><div>
        {!history.turns.length && !live && !finishing && !history.loadingTurns && <div className="aw-empty"><h2>{t('想在画布上做什么？')}</h2>
            <span>{t('描述整屏设计，或用 @ 选中要调整的组件。')}</span></div>}
        {history.turnErrorMessage && <button onClick={() => history.loadTurns(true)}>{t('重新加载会话')}</button>}
        {history.hasMoreTurns && <button onClick={() => history.loadTurns()}>{t('更早的消息')}</button>}
        {[...history.turns].sort((a,b) => a.turnSequence-b.turnSequence).map(turn =>
            <HistoryTurn key={turn.turnId} turn={turn} store={store} fork={fork} resume={resume}
                finishing={finishing && turn.turnId === lastTurn}/>)}
        {(live || finishing) && <>
            {store.liveInputs.map((text,index) => index === 0 && history.turns.some(turn => turn.turnId === outputTurn)
                ? null : <div className="aw-user" key={index}>{text}</div>)}
            <strong className="aw-status">
                <span className={working && !terminal.runNotice ? 'aw-shimmer' : undefined}>
                    {finishing ? t('任务已完成') : terminal.pendingInlineInteraction ? t('等待回复') : t('正在执行')}
                </span> · {Math.max(0,Math.floor(((terminal.runResult?.endedAt ?? now)-terminal.runStartedAt)/1000))} 秒
            </strong>
            {terminal.planSteps.map((step,index) => <p className="aw-step" key={index}>
                {step.status === 'completed' ? '✓' : step.status === 'inProgress' ? '◉' : '○'}&emsp;{step.step}</p>)}
            {terminal.timelineItems.filter(item => ['toolCall','canvasOperation'].includes(item.type)).map(item =>
                <Operation key={item.id} name={item.payload.toolName ?? item.payload.name ?? item.type} payload={item.payload}
                    duration={item.updatedAt-item.createdAt}/>)}
        </>}
        {outputTurn && <Replies key={outputTurn} messages={messages} initial={initial}
            active={live && working && !terminal.runNotice} onDrained={onDrained}
            historyReady={finishing && history.loadedTurnIds.has(lastTurn) && !history.loadingItemTurnIds.has(lastTurn)}/>}
        {live && <>
            {terminal.runNotice && <p role="status"><span className={working && terminal.runNotice.kind === 'waiting' ? 'aw-shimmer' : undefined}>
                {terminal.runNotice.message}
            </span></p>}
            {terminal.pendingInlineInteraction && <AiDrivenInlineInteraction key={store.currentTurnId} interaction={terminal.pendingInlineInteraction}
                onComplete={terminal.completeInlineInteraction}/>}
        </>}
        {!live && terminal.runResult?.status === 'failed' && <p role="alert">{terminal.runResult.message}</p>}
    </div></div>;
});
