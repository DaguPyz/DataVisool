/* Licensed under the DataVisool License. */
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {observer} from 'mobx-react';
import {IconChevronDown,IconPanels,IconPlus,IconSend,IconX} from '@datavisool/icons';
import type {AgentConnection} from '@datavisool/sdk/plugin/contracts/agent';
import type {EditorAiEditingSession, EditorAiReview} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import {useEditorProject} from '@/shared/designer/EditorProjectContext.ts';
import AiDrivenBarStore from './AiDrivenBarStore.ts';
import {getEditorAiRequest} from './api/backendRequest.ts';
import {getAiDrivenShortcutCommands} from './AiDrivenShortcutCommands.ts';
import {resumeInterruptedTask} from './AiDrivenTaskResumeController.ts';
import AiDrivenSettingsPanel from './AiDrivenSettingsPanel.tsx';
import {AgentSidebar} from './AgentSidebar.tsx';
import {AgentConversation} from './AgentConversation.tsx';
import ReviewPane from './ReviewPane.tsx';
import type {AgentToolRegistry, ReviewSessions} from './ReviewSessions.ts';
import './AiDrivenBar.less';

type Props = ConstructorParameters<typeof AiDrivenBarStore>[1] & {
    open: boolean;
    onClose(): void;
    reviews: ReviewSessions;
    tools: AgentToolRegistry;
    builtinNames(): Promise<string[]>;
    models: {list(): Promise<AgentConnection[]>};
};
type Memory = {projectId: string; user: string; project: string};
const Workbench = observer((props: Props) => {
    const t = useDataVisoolUITranslate();
    const {canvas,terminal,i18n,globalMessage,models,reviews,tools,onClose} = props;
    const project = useEditorProject();
    const projectId = project.rootProjectId;
    const [name] = useState(() => canvas.readAiWorkspace()?.projectName || projectId);
    const [store] = useState(() => new AiDrivenBarStore(true,props));
    const [sidebar, showSidebar] = useState(() => window.innerWidth > 660);
    const [pane, showPane] = useState(false);
    const [settings, showSettings] = useState(false);
    const [memory, setMemory] = useState<Memory>();
    const [menu, setMenu] = useState('');
    const [search, setSearch] = useState('');
    const [selection, select] = useState<string[]>([]);
    const [mode, setMode] = useState<'read'|'default'>('default');
    const [draft, setDraft] = useState<{thread: string; review: EditorAiReview; session: EditorAiEditingSession}>();
    const [receipts, setReceipts] = useState<Record<string,string>>({});
    const [sending, setSending] = useState(false);
    const prompt = useRef<HTMLTextAreaElement>(null);
    const file = useRef<HTMLInputElement>(null);
    const threads = store.threadStore;
    const thread = threads.selectedThreadId || '';
    const active = draft?.thread === thread ? draft : undefined;
    const review = active?.review;
    const receipt = receipts[thread];
    useEffect(() => {
        if (props.open) prompt.current?.focus();
        terminal.setInlineHostAvailable(props.open);
    }, [props.open,terminal]);
    const fail = (error: unknown) => globalMessage.error(error instanceof Error ? error.message : String(error));
    useEffect(() => {
        if (!props.open) return;
        let alive = true;
        let version = 0;
        const load = () => {
            const current = ++version;
            void models.list().then(list => { if (alive && current === version) store.applyModelConfigs(list); },
                error => { if (alive && current === version) fail(error); });
        };
        load();
        window.addEventListener('focus',load);
        return () => {
            alive = false;
            window.removeEventListener('focus',load);
        };
    },[store,models,props.open]);
    useEffect(() => {
        terminal.setInlineHostAvailable(true);
        store.setComponentAlive(true);
        store.setHistoryVisible(true);
        store.setMounted(true);
        return () => {
            terminal.setInlineHostAvailable(false);
            store.destroy();
        };
    },[store,terminal]);
    useEffect(() => {
        if (!store.running && thread !== store.historyStore.threadId) {
            terminal.reset();
            select([]);
        }
        if (thread) store.selectThreadFromHistory(thread);
        else store.startNewConversation();
    }, [thread,store,store.running]);
    useEffect(() => {
        let disposed = false;
        let stop: (() => void) | undefined;
        if (!props.open) return;
        if (window.innerWidth <= 660) showSidebar(false);
        setMenu('');
        void Promise.resolve().then(() => reviews.get(thread).ready).then(session => {
            if (disposed) return;
            session.beginReview();
            const refresh = () => {
                const review = session.readReview();
                if (!review || disposed) return;
                setDraft({thread,session,review});
                select(ids => ids.filter(id => review.canvas.components.some(item => item.id === id)));
                if (review.changes.length) showPane(true);
            };
            stop = session.subscribeReview(refresh);
            refresh();
        }).catch(error => { if (!disposed) fail(error); });
        return () => { disposed = true; stop?.(); };
    }, [thread,reviews,props.open]);
    const send = async (compact = false) => {
        if (!review || sending) return;
        setMenu('');
        setSending(true);
        try {
            await store.submitPrompt({reviews,tools,builtinNames:props.builtinNames,ids:[...selection],revision:review.revision,permission:mode,compact,receipt});
        } catch (error) { fail(error); }
        finally { setSending(false); }
    };
    const connection = store.modelConfigs.find(item => item.id === store.modelConfigId);
    const model = store.selectedModel;
    const latest = store.historyStore.turns.reduce<typeof store.historyStore.turns[number] | undefined>(
        (last, item) => !last || item.turnSequence > last.turnSequence ? item : last, undefined);
    const usage = store.running ? terminal.tokenUsage : latest?.usage ?? terminal.tokenUsage;
    const used = Number(usage?.activeContextTokens ?? 0);
    const limit = Number(model?.contextWindow || usage?.contextCapacityTokens || 0);
    const candidates = review?.canvas.components.filter(item => item.type !== 'group') ?? [];
    const mention = store.content.match(/@([^@\s]*)$/);
    const commands = getAiDrivenShortcutCommands(store.content);
    const range = selection.length > 1 ? '已选 ' + selection.length + ' 个组件' : candidates.find(item => item.id === selection[0])?.name || (selection.length ? '已选 1 个组件' : t('整个画布'));
    const toggle = (key: string) => {setSearch(''); setMenu(menu === key ? '' : key);};
    const api = getEditorAiRequest();
    if (!props.open) return null;
    return createPortal(<div className="agent-workbench" onKeyDown={event => {
        event.stopPropagation();
        if (event.key === 'Escape') {
            if (memory) setMemory(undefined);
            else if (settings) showSettings(false);
            else if (menu) setMenu('');
            else onClose();
        }
    }}>
        {sidebar && <AgentSidebar store={store} reviews={reviews} projectName={name} collapse={() => showSidebar(false)}
            settings={() => showSettings(true)} memory={async () => {
                const data = await api.post<Memory>('/api/aiDriven/memory/read',{projectId});
                if (data) setMemory({projectId,user:data.user || '',project:data.project || ''});
            }}/>}
        <main>
            <header>{!sidebar && <button onClick={() => showSidebar(true)} title={t('展开会话')}><IconPanels size={16}/></button>}
                <strong title={name}>{threads.selectedThread?.title || t('新会话')}</strong><div className="aw-fill"/>
                {!pane && <button onClick={() => showPane(true)}>{t('画布审查')}{review?.changes.length ? ' · '+review.changes.length : ''}</button>}
                <button aria-label={t('退出工作台')} onClick={onClose}><IconX size={17}/></button></header>
            <AgentConversation key={thread} store={store} terminal={terminal} fork={async itemId => {
                const created = await api.post<{threadId:string}>('/api/aiDriven/thread/fork',{projectId,itemId});
                if (!created) return;
                threads.setArchivedFilter(false);
                await threads.loadThreads(true);
                threads.selectThread(created.threadId);
            }} resume={turn => {
                const budget = turn.status === 'budgetExhausted';
                const limits = turn.limits ?? turn.latestRun?.limits;
                const extension: Record<string,number> = {};
                if (budget) {
                    if (!limits) return globalMessage.error('无法读取原预算');
                    const increase = (key: 'maxTotalTokens'|'maxToolCalls'|'maxModelCalls'|'maxWriteCalls'|'maxFrontendInteractions'|'maxDurationMs',
                        usageKey: string, amount: number, max: number) => {
                        const current = Math.max(Number(limits[key]),Number(turn.usage?.[usageKey] ?? 0));
                        if (current < max) extension[key] = Math.min(max,current+amount);
                    };
                    if (limits.tokenBudgetEnabled) increase('maxTotalTokens','totalTokens',100000,10000000);
                    if (limits.callBudgetEnabled) {
                        increase('maxModelCalls','modelCalls',10,1000);
                        increase('maxToolCalls','toolCalls',30,5000);
                        increase('maxWriteCalls','writeCalls',10,1000);
                        increase('maxFrontendInteractions','frontendInteractions',10,500);
                    }
                    if (limits.durationBudgetEnabled) increase('maxDurationMs','elapsedMs',600000,86400000);
                    if (!Object.keys(extension).length) return globalMessage.warning('已达到可授权的预算上限');
                    const labels: Record<string,string> = {maxTotalTokens:'Token',maxModelCalls:'模型请求',maxToolCalls:t('工具调用'),
                        maxWriteCalls:'写操作',maxFrontendInteractions:'前端交互',maxDurationMs:'时长（毫秒）'};
                    if (!window.confirm('将累计预算调整为以下上限并继续？\n'+Object.entries(extension)
                        .map(([key,value]) => labels[key]+' '+value).join('\n'))) return;
                }
                void resumeInterruptedTask(store,projectId,turn,budget ? extension : undefined,canvas,terminal,globalMessage,i18n.translate);
            }}/>
            <div className="aw-compose">
                {store.running && <div className="aw-row"><span>{store.stopping ? t('正在停止') : t('任务执行中')}</span>
                    <div className="aw-fill"/>
                    <button disabled={!store.currentRunId} onClick={() => api.post('/api/aiDriven/task/pause',{projectId,threadId:store.currentThreadId,turnId:store.currentTurnId,runId:store.currentRunId})}>{t('暂停')}</button>
                    <button disabled={store.stopping} onClick={store.stopCurrentTask}>{t('停止')}</button></div>}
                {menu === 'model' ? <div className="aw-popup">
                    <input autoFocus placeholder={t('搜索型号或连接')} value={search} onChange={e => setSearch(e.target.value)}/>
                    {!store.modelConfigs.length && <p>{t('请先在 AI 模型管理中启用连接和型号。')}</p>}
                    {store.modelConfigs.map(row => {
                        const variants = row.variants.filter(item => [row.name,item.modelId,item.displayName].join(' ').toLowerCase().includes(search.toLowerCase()));
                        return !!variants.length && <section key={row.id}><b>{row.name}</b>{variants.map(item =>
                            <button key={item.modelId} aria-pressed={item === model} onClick={() => {
                                store.selectModelConfigId(row.id); store.setRuntimeModelId(item.modelId); setMenu('');
                            }}>{item.displayName} <small>{item.modelId}{row.defaultVariant === item.modelId ? ' · 默认' : ''}</small></button>)}</section>;
                    })}
                </div> : menu === 'context' ? <div className="aw-popup"><p>当前占用 {used.toLocaleString()} / {limit.toLocaleString()} Token</p>
                    <p>本轮累计 {Number(usage?.totalTokens || 0)} Token　已压缩 {Number(usage?.compactionCount || 0)} 次</p>
                    <button disabled={store.running || !thread || !model} onClick={() => send(true)}>{t('手动压缩上下文')}</button></div>
                    : mention ? <div className="aw-popup">
                        {candidates.filter(item => (item.name || item.id).includes(mention[1])).map(item =>
                            <button key={item.id} onClick={() => {
                                select([...new Set([...selection,item.id])]); showPane(true);
                                store.setContent(store.content.slice(0,mention.index)+'@'+(item.name || item.id)+' '); prompt.current?.focus();
                            }}>{item.name || item.id}</button>)}
                        {!candidates.length && <p>{t('当前画布没有组件')}</p>}</div>
                    : commands.length > 0 && <div className="aw-popup">{commands.map(item => <button key={item.command}
                        onClick={() => {store.setContent('/'+item.command+' '); prompt.current?.focus();}}>/{item.command}　{item.summary}</button>)}</div>}
                <div className="aw-input">
                    <div>{store.imageAttachments.map(image => <button key={image.id} onClick={() => store.removeImageAttachment(image.id)}>
                        <img src={image.previewUrl} alt={image.originalName}/> ×</button>)}</div>
                    <textarea value={store.content} ref={prompt} placeholder={store.running ? t('补充新的要求…') : t('描述需求，@ 引用组件，/ 使用快捷指令')}
                        onFocus={() => setMenu('')} onChange={e => store.setContent(e.target.value)}
                        onPaste={e => {if (e.clipboardData.files.length) void store.uploadPastedImageFiles(Array.from(e.clipboardData.files));}}
                        onKeyDown={e => {if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {e.preventDefault(); void send();}}}/>
                    <div className="aw-line">
                        <input ref={file} type="file" hidden multiple accept="image/*" onChange={e => {void store.uploadPastedImageFiles(Array.from(e.target.files ?? [])); e.target.value='';}}/>
                        <button title={t('附加图片')} disabled={store.running || model?.vision === false} onClick={() => file.current?.click()}><IconPlus size={17}/></button>
                        <button className="aw-model" disabled={store.running} onClick={() => toggle('model')}><span>{model ? model.displayName+' · '+connection?.name : t('选择模型')}</span><IconChevronDown size={12}/></button>
                        <div className="aw-fill"/>
                        <button className="aw-send" aria-label={store.running ? t('追加要求') : t('发送')} disabled={sending || !review || store.submitting || !store.content.trim() || (!store.running && !model)} onClick={() => send()}><IconSend size={16}/></button>
                    </div>
                </div>
                <div className="aw-options">
                    <button title={range} onClick={() => showPane(true)}>{range}</button>
                    <select aria-label={t('权限模式')} disabled={store.running} value={mode} onChange={e => setMode(e.target.value as typeof mode)}>
                        <option value="default">{t('默认权限')}</option><option value="read">{t('只读')}</option></select>
                    <div className="aw-fill"/><button onClick={() => toggle('context')}>{t('上下文')} {limit ? Math.round(used*100/limit)+'%' : '—'}</button>
                </div>
            </div>
        </main>
        {pane && active && <ReviewPane key={thread} {...active} project={project} ids={selection} select={select} receipt={receipt}
            report={value => setReceipts(old => ({...old,[thread]:value}))} close={() => showPane(false)}
            locked={store.running || sending || mode === 'read' || threads.selectedThread?.status === 'archived'}
            comment={label => {store.setContent('请调整「'+label+'」，'); prompt.current?.focus();}}/>}
        {settings && <div className="aw-mask"><AiDrivenSettingsPanel visible running={store.running} onClose={() => showSettings(false)}/></div>}
        {memory && <div className="aw-mask"><section role="dialog" className="aw-dialog">
            <header><strong>{t('记忆管理')}</strong><div className="aw-fill"/><button onClick={() => setMemory(undefined)}><IconX size={15}/></button></header>
            {(['user','project'] as const).map(key => <label key={key}>{key === 'user' ? t('用户记忆 · 所有项目') : '项目记忆 · '+name}
                <textarea maxLength={8000} value={memory[key]} placeholder={t('留空并保存即可清除')} onChange={e => setMemory({...memory,[key]:e.target.value})}/></label>)}
            <button className="aw-primary" onClick={async () => {
                if (await api.post('/api/aiDriven/memory/save',memory)) {setMemory(undefined);globalMessage.success('记忆已更新');}
            }}>{t('保存记忆')}</button></section></div>}
    </div>,document.body);
});

export default function AiDrivenBar(props: Props) {
    const opened = useRef(false);
    if (props.open) opened.current = true;
    return opened.current ? <Workbench {...props}/> : null;
}
