/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {IconX, IconPencil, IconFolder, IconHistory, IconPlus, IconRefresh} from "@datavisool/icons";
import {Button, Input} from "@datavisool/ui";
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {observer} from "mobx-react";
import {type KeyboardEvent, useEffect, useState} from "react";
import type {AiDrivenHistoryStore} from "./AiDrivenHistoryStore.ts";
import type {AiDrivenThreadStore} from "./AiDrivenThreadStore.ts";
import AiDrivenTurnView from "./AiDrivenTurnView.tsx";
import "./AiDrivenHistoryPanel.less";
import type {IAiDrivenTurn} from "./AiDrivenThreadTypes.ts";
import type {IAiDrivenBudgetExtension} from "../types/AiDrivenTaskSubmitTypes.ts";

interface AiDrivenHistoryPanelProps {
    visible: boolean;
    threadStore: AiDrivenThreadStore;
    historyStore: AiDrivenHistoryStore;
    onClose: () => void;
    onNewConversation?: () => void;
    onThreadSelected?: (threadId: string) => void;
    onResumeTurn?: (turn: IAiDrivenTurn, budgetExtension?: IAiDrivenBudgetExtension) => void;
}

const AiDrivenHistoryPanel = observer(({
    visible,
    threadStore,
    historyStore,
    onClose,
    onNewConversation,
    onThreadSelected,
    onResumeTurn,
}: AiDrivenHistoryPanelProps) => {
    const uiTranslate = useDataVisoolUITranslate();
    const [renaming, setRenaming] = useState(false);
    const [titleDraft, setTitleDraft] = useState("");
    const selectedThread = threadStore.selectedThread;

    useEffect(() => {
        setRenaming(false);
        setTitleDraft(selectedThread?.title ?? "");
    }, [selectedThread?.threadId, selectedThread?.title]);

    useEffect(() => {
        if (!visible)
            return;
        if (threadStore.projectId && threadStore.selectedThreadId) {
            void historyStore.openThread(threadStore.projectId, threadStore.selectedThreadId);
        } else {
            historyStore.clear();
        }
    }, [historyStore, threadStore.projectId, threadStore.selectedThreadId, visible]);

    if (!visible)
        return null;

    const selectThread = (threadId: string) => {
        threadStore.selectThread(threadId);
        onThreadSelected?.(threadId);
    };
    const startNewConversation = () => {
        threadStore.startNewConversation();
        historyStore.clear();
        onNewConversation?.();
    };
    const saveTitle = async () => {
        if (!selectedThread)
            return;
        const updated = await threadStore.renameThread(selectedThread.threadId, titleDraft);
        if (updated)
            setRenaming(false);
    };
    const handleTitleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter") {
            event.preventDefault();
            void saveTitle();
        } else if (event.key === "Escape") {
            setRenaming(false);
            setTitleDraft(selectedThread?.title ?? "");
        }
    };

    return (
        <aside className="ai-driven-history-panel" aria-label={uiTranslate("AI 历史记录")}>
            <header className="ai-driven-history-header">
                <div>
                    <IconHistory size={18}/>
                    <strong>{uiTranslate("AI 历史记录")}</strong>
                </div>
                <Button className="ai-driven-history-icon-button"
                        type="text"
                        size="sm"
                        icon={<IconX size={15}/>}
                        aria-label={uiTranslate("关闭历史记录")}
                        title={uiTranslate("关闭历史记录")}
                        onClick={onClose}/>
            </header>

            <div className="ai-driven-history-layout">
                <nav className="ai-driven-history-thread-pane" aria-label={uiTranslate("对话列表")}>
                    <Button className="ai-driven-history-new-button"
                            type="primary"
                            size="sm"
                            icon={<IconPlus size={14}/>}
                            onClick={startNewConversation}>
                        {uiTranslate("新对话")}
                    </Button>
                    <div className="ai-driven-history-filter" role="group" aria-label={uiTranslate("对话筛选")}>
                        <button type="button"
                                aria-pressed={!threadStore.archivedFilter}
                                onClick={() => threadStore.setArchivedFilter(false)}>
                            {uiTranslate("进行中")}
                        </button>
                        <button type="button"
                                aria-pressed={threadStore.archivedFilter}
                                onClick={() => threadStore.setArchivedFilter(true)}>
                            {uiTranslate("已归档")}
                        </button>
                    </div>
                    <div className="ai-driven-history-thread-list">
                        {threadStore.threads.map((thread) => (
                            <button key={thread.threadId}
                                    type="button"
                                    className="ai-driven-history-thread-item"
                                    aria-current={thread.threadId === threadStore.selectedThreadId ? "page" : undefined}
                                    onClick={() => selectThread(thread.threadId)}>
                                <strong>{thread.title || uiTranslate("未命名对话")}</strong>
                                <span>{thread.preview || uiTranslate("暂无摘要")}</span>
                                <time>{formatThreadTime(thread.lastActivityAt)}</time>
                            </button>
                        ))}
                        {threadStore.loading && <div className="ai-driven-history-loading">{uiTranslate("正在加载对话…")}</div>}
                        {!threadStore.loading && threadStore.threads.length === 0 && (
                            <div className="ai-driven-history-empty-inline">
                                {threadStore.archivedFilter ? uiTranslate("暂无已归档对话") : uiTranslate("暂无历史对话")}
                            </div>
                        )}
                        {threadStore.hasMore && !threadStore.loadingMore && (
                            <Button type="text" size="sm" onClick={() => void threadStore.loadThreads(false)}>
                                {uiTranslate("加载更多对话")}
                            </Button>
                        )}
                        {threadStore.loadingMore && <div className="ai-driven-history-loading">{uiTranslate("正在加载…")}</div>}
                        {threadStore.errorMessage && (
                            <div className="ai-driven-history-error" role="alert">{threadStore.errorMessage}</div>
                        )}
                    </div>
                </nav>

                <main className="ai-driven-history-content-pane">
                    {!selectedThread ? (
                        <div className="ai-driven-history-empty-state">
                            <IconPlus size={24}/>
                            <strong>{uiTranslate("开始一个新对话")}</strong>
                            <span>{uiTranslate("发送第一条需求后，对话会自动保存到当前项目。")}</span>
                        </div>
                    ) : (
                        <>
                            <div className="ai-driven-history-thread-header">
                                <div className="ai-driven-history-thread-title">
                                    {renaming ? (
                                        <>
                                            <label className="ai-driven-history-visually-hidden"
                                                   htmlFor="ai-driven-history-title-input">
                                                {uiTranslate("对话标题")}
                                            </label>
                                            <Input id="ai-driven-history-title-input"
                                                   value={titleDraft}
                                                   inputSize="sm"
                                                   onChange={setTitleDraft}
                                                   onKeyDown={handleTitleKeyDown}/>
                                        </>
                                    ) : <h2>{selectedThread.title || uiTranslate("未命名对话")}</h2>}
                                    <span>{selectedThread.status === "archived" ? uiTranslate("只读") : uiTranslate("可继续")}</span>
                                </div>
                                <div className="ai-driven-history-thread-actions">
                                    {renaming ? (
                                        <>
                                            <Button size="sm"
                                                    type="primary"
                                                    disabled={!titleDraft.trim() || threadStore.mutating}
                                                    loading={threadStore.mutating}
                                                    onClick={() => void saveTitle()}>
                                                {uiTranslate("保存")}
                                            </Button>
                                            <Button size="sm" type="text" onClick={() => setRenaming(false)}>
                                                {uiTranslate("取消")}
                                            </Button>
                                        </>
                                    ) : (
                                        <Button className="ai-driven-history-icon-button"
                                                type="text"
                                                size="sm"
                                                icon={<IconPencil size={14}/>}
                                                aria-label={uiTranslate("重命名对话")}
                                                title={uiTranslate("重命名对话")}
                                                onClick={() => setRenaming(true)}/>
                                    )}
                                    <Button className="ai-driven-history-icon-button"
                                            type="text"
                                            size="sm"
                                            loading={threadStore.mutating}
                                            icon={selectedThread.status === "archived"
                                                ? <IconRefresh size={14}/>
                                                : <IconFolder size={14}/>}
                                            aria-label={selectedThread.status === "archived" ? uiTranslate("恢复对话") : uiTranslate("归档对话")}
                                            title={selectedThread.status === "archived" ? uiTranslate("恢复对话") : uiTranslate("归档对话")}
                                            onClick={() => void threadStore.setThreadArchived(
                                                selectedThread.threadId,
                                                selectedThread.status !== "archived",
                                            )}/>
                                </div>
                            </div>
                            {selectedThread.status === "archived" && (
                                <div className="ai-driven-history-readonly" role="status">
                                    {uiTranslate("此对话已归档。恢复后才能继续发送需求。")}
                                </div>
                            )}
                            <div className="ai-driven-history-turn-list">
                                {historyStore.turns.map((turn) => (
                                    <AiDrivenTurnView key={turn.turnId}
                                                      turn={turn}
                                                      items={historyStore.itemsByTurn[turn.turnId] ?? []}
                                                      expanded={historyStore.expandedTurnIds.has(turn.turnId)}
                                                      loadingItems={historyStore.loadingItemTurnIds.has(turn.turnId)}
                                                      itemsLoaded={historyStore.loadedTurnIds.has(turn.turnId)}
                                                      hasMoreItems={historyStore.nextItemCursorByTurn[turn.turnId] !== null
                                                          && historyStore.nextItemCursorByTurn[turn.turnId] !== undefined}
                                                      errorMessage={historyStore.itemErrorsByTurn[turn.turnId]}
                                                      onToggle={() => historyStore.toggleTurn(turn.turnId)}
                                                      onLoadMoreItems={() => void historyStore.loadItems(turn.turnId, false)}
                                                      onResume={onResumeTurn && selectedThread?.status !== "archived"
                                                          ? (budgetExtension) => onResumeTurn(turn, budgetExtension)
                                                          : undefined}/>
                                ))}
                                {historyStore.loadingTurns && <div className="ai-driven-history-loading">{uiTranslate("正在加载对话内容…")}</div>}
                                {!historyStore.loadingTurns && historyStore.turns.length === 0 && (
                                    <div className="ai-driven-history-empty-state is-compact">
                                        <strong>{uiTranslate("此对话还没有内容")}</strong>
                                    </div>
                                )}
                                {historyStore.turnErrorMessage && (
                                    <div className="ai-driven-history-error" role="alert">{historyStore.turnErrorMessage}</div>
                                )}
                                {historyStore.hasMoreTurns && !historyStore.loadingMoreTurns && (
                                    <Button type="text" size="sm" onClick={() => void historyStore.loadTurns(false)}>
                                        {uiTranslate("加载更多轮次")}
                                    </Button>
                                )}
                            </div>
                        </>
                    )}
                </main>
            </div>
        </aside>
    );
});

const formatThreadTime = (timestamp: number) => {
    if (!Number.isFinite(timestamp))
        return "";
    return new Date(timestamp).toLocaleDateString(undefined, {month: "2-digit", day: "2-digit"});
};

export default AiDrivenHistoryPanel;
