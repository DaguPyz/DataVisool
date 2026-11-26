/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {LocalizedText} from '@/i18n/LocalizedText.tsx';
import {useLayoutEffect, useRef, useState, type KeyboardEvent} from 'react';
import './BPPageTabs.less';
import {Dropdown, Input} from "@datavisool/ui";
import type {EditorBlueprintPageTabsProps} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import type {GlobalModalService} from '@datavisool/sdk/plugin/contracts/globalModal';
import {Check, Copy, Delete, Edit, FileText, More, Plus} from "@icon-park/react";

const PageIcon = () => <FileText size={16} strokeWidth={3}
                                theme="multi-color" fill={['currentColor', 'none', 'none', 'none']}
                                aria-hidden="true"/>;

export default function BPPageTabs({
    globalModal, pages, activePageId, selectPage, addPage, renamePage, deletePage,
}: EditorBlueprintPageTabsProps & {readonly globalModal: GlobalModalService}) {
    const uiTranslate = useDataVisoolUITranslate();
    const tabsContainerRef = useRef<HTMLDivElement>(null);
    const renameTargetRef = useRef<string | null>(null);
    const deleteConfirmation = useRef<string>();
    const [editingTabId, setEditingTabId] = useState<string | null>(null);
    const [editName, setEditName] = useState('');
    const activePageName = pages.find(page => page.pageId === activePageId)?.pageName;

    useLayoutEffect(() => () => {
        const id = deleteConfirmation.current;
        deleteConfirmation.current = undefined;
        if (id !== undefined) globalModal.destroy(id);
    }, [globalModal]);

    useLayoutEffect(() => {
        const container = tabsContainerRef.current;
        if (!container) return;
        const revealActiveTab = () => {
            const activeTab = container.querySelector<HTMLElement>('.bp-footer-tab.active');
            if (!activeTab) return;
            const viewport = container.getBoundingClientRect();
            const tab = activeTab.getBoundingClientRect();
            if (tab.left < viewport.left) container.scrollLeft -= viewport.left - tab.left;
            else if (tab.right > viewport.right) container.scrollLeft += tab.right - viewport.right;
        };
        revealActiveTab();
        const observer = new ResizeObserver(revealActiveTab);
        observer.observe(container);
        return () => observer.disconnect();
    }, [activePageId, pages.length, editingTabId, activePageName]);

    const handleTabClick = (pageId: string) => {
        if (pageId !== activePageId) selectPage(pageId);
    };

    const finishRename = () => {
        // Use the page that began editing, even if a blur coincides with a page switch.
        const target = pages.find(page => page.pageId === renameTargetRef.current);
        renameTargetRef.current = null;
        if (target && editName.trim()) renamePage(target.pageId, editName.trim());
        setEditingTabId(null);
        setEditName('');
    };

    const cancelRename = () => {
        renameTargetRef.current = null;
        setEditingTabId(null);
        setEditName('');
    };

    const activeEditName = (pageId: string) => {
        const target = pages.find(page => page.pageId === pageId);
        if (!target) return;
        handleTabClick(pageId);
        renameTargetRef.current = pageId;
        setEditName(target.pageName);
        setEditingTabId(pageId);
    };

    const handleRenameKeyDown = (event: KeyboardEvent) => {
        event.stopPropagation();
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Enter') {
            event.preventDefault();
            finishRename();
        } else if (event.key === 'Escape') {
            event.preventDefault();
            cancelRename();
        }
    };

    const handleTabKeyDown = (event: KeyboardEvent, index: number) => {
        let nextIndex = index;
        if (event.key === 'ArrowRight') nextIndex = (index + 1) % pages.length;
        else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + pages.length) % pages.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = pages.length - 1;
        else return;
        event.preventDefault();
        event.stopPropagation();
        handleTabClick(pages[nextIndex].pageId);
        tabsContainerRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
    };

    const addNewPage = () => {
        const pageId = addPage();
        if (pageId !== undefined) handleTabClick(pageId);
    };

    const confirmDeletePage = (pageId: string) => {
        if (pages.length <= 1 || deleteConfirmation.current !== undefined) return;
        const id = globalModal.confirm({
            title: <LocalizedText source="删除页面"/>,
            content: <LocalizedText source="删除后将无法恢复，确认删除吗？"/>,
            onOk: () => {
                if (deleteConfirmation.current === id) deletePage(pageId);
            },
            afterClose: () => {
                if (deleteConfirmation.current === id) deleteConfirmation.current = undefined;
            },
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
        });
        deleteConfirmation.current = id;
    };

    const pageItems = pages.map(tab => ({
        key: tab.pageId,
        label: <span className={`bp-footer-more-item ${activePageId === tab.pageId ? 'active' : ''}`}>
            <PageIcon/>
            <span className="bp-footer-overview-name" title={tab.pageName}>{tab.pageName}</span>
            {activePageId === tab.pageId && <Check size={14} aria-hidden="true"/>}
        </span>,
        onClick: () => handleTabClick(tab.pageId),
    }));

    return (
        <div className="bp-footer-tabs" data-bp-ui>
            <Dropdown menu={{items: pageItems}} trigger={['click']} placement="topLeft"
                      popupClassName="bp-workspace-popup bp-footer-overview-popup">
                <button type="button" className="bp-footer-overview" aria-label={uiTranslate("页面总览")}
                        title={uiTranslate('页面总览 · {count} 个页面', {count: pages.length})}>
                    <Copy size={17} strokeWidth={3} aria-hidden="true"/>
                    <span className="bp-footer-page-count">{String(pages.length).padStart(2, '0')}</span>
                </button>
            </Dropdown>
            <span className="bp-footer-divider" aria-hidden="true"/>
            <div className="bp-footer-tabs-container" ref={tabsContainerRef} role="tablist" aria-label={uiTranslate("蓝图页面")}>
                {pages.map((tab, index) => {
                    const active = activePageId === tab.pageId;
                    return <div key={tab.pageId} className={`bp-footer-tab ${active ? 'active' : ''}`}>
                        {editingTabId === tab.pageId ? (
                            <div className="bp-footer-tab-rename">
                                <PageIcon/>
                                <label className="bp-footer-rename-label" htmlFor="bp-footer-rename-input">{uiTranslate("页面名称")}</label>
                                <Input id="bp-footer-rename-input" autoFocus inputSize="sm" value={editName}
                                       onChange={setEditName} onFocus={event => event.target.select()}
                                       onBlur={finishRename} onKeyDown={handleRenameKeyDown}
                                       className="bp-footer-tab-input"/>
                            </div>
                        ) : (
                            <>
                                <button type="button" role="tab" aria-selected={active} tabIndex={active ? 0 : -1}
                                        className="bp-footer-tab-select" title={tab.pageName}
                                        onClick={() => handleTabClick(tab.pageId)}
                                        onDoubleClick={() => activeEditName(tab.pageId)}
                                        onKeyDown={event => handleTabKeyDown(event, index)}>
                                    <PageIcon/>
                                    <span className="bp-footer-tab-text">{tab.pageName}</span>
                                </button>
                                {active && <Dropdown trigger={['click']} placement="topLeft"
                                                     popupClassName="bp-workspace-popup bp-footer-actions-popup"
                                                     menu={{items: [
                                                         {key: 'rename', label: uiTranslate('重命名'), icon: <Edit size={16}/>,
                                                             onClick: () => activeEditName(tab.pageId)},
                                                         {key: 'delete', label: uiTranslate('删除页面'), icon: <Delete size={16}/>, danger: true,
                                                         disabled: pages.length <= 1,
                                                         onClick: () => confirmDeletePage(tab.pageId)},
                                                     ]}}>
                                    <button type="button" className="bp-footer-tab-more"
                                            aria-label={uiTranslate('页面操作 {name}', {name: tab.pageName})} title={uiTranslate("页面操作")}>
                                        <More size={16} aria-hidden="true"/>
                                    </button>
                                </Dropdown>}
                            </>
                        )}
                    </div>;
                })}
            </div>
            <span className="bp-footer-divider" aria-hidden="true"/>
            <button type="button" className="bp-footer-add" aria-label={uiTranslate("新增页面")} title={uiTranslate("新增页面")} onClick={addNewPage}>
                <Plus size={18} strokeWidth={3} aria-hidden="true"/>
            </button>
        </div>
    );
}
