/* Licensed under the DataVisool License. */
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {observer} from 'mobx-react';
import {useState} from 'react';
import {IconBrain, IconHistory, IconPlus, IconSettings, IconSearch, IconPanels, IconEllipsis} from '@datavisool/icons';
import type AiDrivenBarStore from './AiDrivenBarStore.ts';
import {getEditorAiRequest} from './api/backendRequest.ts';
import type {ReviewSessions} from './ReviewSessions.ts';

function period(time: number) {
    const today = new Date();
    today.setHours(0,0,0,0);
    const days = Math.ceil((today.getTime()-time)/86400000);
    if (days <= 0) return '今天';
    if (days === 1) return '昨天';
    if (days <= (today.getDay()+6)%7) return '本周早些时候';
    return days <= 30 ? '过去 30 天' : '更早';
}

export const AgentSidebar = observer(({store,projectName,reviews,collapse,settings,memory}: {
    store: AiDrivenBarStore; projectName: string; reviews: ReviewSessions;
    collapse(): void; settings(): void; memory(): void;
}) => {
    const t = useDataVisoolUITranslate();
    const threads = store.threadStore;
    const [query, search] = useState('');
    const [menu, toggle] = useState('');
    const rows = threads.threads.filter(thread => [thread.title,thread.preview].join(' ').toLowerCase().includes(query.toLowerCase()));
    const fresh = () => {
        threads.setArchivedFilter(false);
        threads.startNewConversation();
        store.startNewConversation();
        store.applyModelConfigs(store.modelConfigs,true);
        store.resetAfterSubmit();
        search('');
        if (window.innerWidth <= 660) collapse();
    };
    return <aside className="aw-left">
        <header><IconBrain size={20}/><strong>{t('Agent 工作台')}</strong><div className="aw-fill"/>
            <button title={t('收起会话')} onClick={collapse}><IconPanels size={16}/></button></header>
        <div className="aw-project" title={projectName}>{projectName}</div>
        <button disabled={store.running} onClick={fresh}><IconPlus size={16}/>{t('新建会话')}</button>
        <label><IconSearch size={15}/><input placeholder={t('搜索会话')} value={query} onChange={e => search(e.target.value)}/></label>
        <nav>
            {threads.errorMessage && <button onClick={() => threads.loadThreads(true)}>{t('重试加载会话')}</button>}
            {rows.map((thread,i) => {
                const id = thread.threadId;
                const title = thread.title || thread.preview || t('新会话');
                const archived = thread.status === 'archived';
                return <div key={id}>
                    {(!i || period(rows[i-1].lastActivityAt) !== period(thread.lastActivityAt)) && <h4>{period(thread.lastActivityAt)}</h4>}
                    <div className="aw-thread" data-active={id === threads.selectedThreadId}>
                        <button title={title} disabled={store.running} onClick={() => {threads.selectThread(id); if (window.innerWidth <= 660) collapse();}}>{title}</button>
                        <button aria-label={'管理会话 ' + title} disabled={store.running} onClick={() => toggle(menu === id ? '' : id)}><IconEllipsis size={15}/></button>
                    </div>
                    {menu === id && <div className="aw-thread-menu">
                        <button onClick={() => {toggle(''); const value = window.prompt('重命名会话',title)?.trim(); if (value) void threads.renameThread(id,value);}}>重命名</button>
                        <button onClick={() => {toggle(''); void threads.setThreadArchived(id,!archived);}}>{archived ? '恢复' : '归档'}</button>
                        <button onClick={async () => {
                            if (!window.confirm('删除会话及其草稿？')) return;
                            const deleted = await getEditorAiRequest().post<boolean>('/api/aiDriven/thread/delete',{projectId:threads.projectId,threadId:id});
                            if (!deleted) return;
                            reviews.close(id);
                            if (threads.selectedThreadId === id) fresh();
                            await threads.loadThreads(true);
                        }}>删除</button>
                    </div>}
                </div>;
            })}
            {threads.hasMore && <button disabled={threads.loadingMore} onClick={() => threads.loadThreads()}>加载更多</button>}
        </nav>
        <button disabled={store.running} aria-pressed={threads.archivedFilter} onClick={() => threads.setArchivedFilter(!threads.archivedFilter)}><IconHistory size={15}/>{threads.archivedFilter ? t('返回当前会话') : t('已归档')}</button>
        <button onClick={memory}><IconBrain size={15}/>{t('记忆管理')}</button>
        <button onClick={settings}><IconSettings size={15}/>{t('设置')}</button>
    </aside>;
});
