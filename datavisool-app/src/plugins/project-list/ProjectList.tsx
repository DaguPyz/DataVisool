/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {getContext} from '@/visloom/index.ts';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {LocalizedText} from "@datavisool/ui/basic";
import React, {memo, useCallback, useEffect, useId, useRef, useSyncExternalStore} from 'react';
import {Button, Input, Pagination} from "@datavisool/ui";
import type {ProjectCreationService} from "@datavisool/sdk/plugin/contracts/projectCreation";
import type {RouterService} from "@datavisool/sdk/plugin/contracts/router";
import type {I18nBinding} from "@datavisool/sdk/plugin/contracts/i18n";
import {IconGrid, IconList, IconPlus, IconSearch} from "@datavisool/icons";
import type {BaseApi} from "@/api/engineering/BaseApi.ts";
import type {IPage, IProjectInfoManager} from "@datavisool/sdk/types";
import DelProjectDialog from "./DelProjectDialog.tsx";
import CloneProjectDialog from "./CloneProjectDialog.tsx";
import ProjectItem from "./ProjectItem.tsx";
import "./ProjectList.less";

interface ProjectListProps extends I18nBinding {
    readonly canOperate: () => boolean;
    readonly openProjectCreation: ProjectCreationService['open'];
    readonly navigate: RouterService['navigate'];
    readonly baseApi: BaseApi;
    readonly trackWrite: <T>(request: Promise<T>) => Promise<T>;
}

type ProjectListView = "cards" | "list";

const PROJECT_LIST_VIEW_KEY = "datavisool-project-list-view";

function readProjectListView(): ProjectListView {
    try {
        return localStorage.getItem(PROJECT_LIST_VIEW_KEY) === "list" ? "list" : "cards";
    } catch {
        return "cards";
    }
}

const formatProjectDate = (value?: unknown) => {
    if (!value) return "";
    if (Array.isArray(value) && value.length >= 3) {
        const [year, month, day] = value;
        return `${year}/${String(month).padStart(2, "0")}/${String(day).padStart(2, "0")}`;
    }
    if (typeof value !== "string" && typeof value !== "number") return "";
    const text = String(value);
    const date = new Date(text);
    if (Number.isNaN(date.getTime())) return text.replace(/-/g, "/").slice(0, 10);
    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, "0");
    const day = `${date.getDate()}`.padStart(2, "0");
    return `${year}/${month}/${day}`;
}

const ProjectList = memo(({i18n, subscribeLocale, canOperate, openProjectCreation, navigate, baseApi, trackWrite}: ProjectListProps) => {
    const globalMessage = getContext().get(globalMessageKey);
    useSyncExternalStore(subscribeLocale, i18n.getLocale);
    const tx = i18n.translate;
    const searchId = useId();
    const [view, setView] = React.useState(readProjectListView);
    const cardViewLabel = tx("卡片视图");
    const listViewLabel = tx("列表视图");
    const [delDialog, setDelDialog] = React.useState(false);
    const [cloneDialog, setCloneDialog] = React.useState(false);
    const [searchValue, setSearchValue] = React.useState("");
    const delIdRef = useRef<string>("");
    const cloneIdRef = useRef<string>("");
    const viewportRef = useRef<HTMLDivElement>(null);
    const itemsRef = useRef<HTMLDivElement>(null);
    const pageAnchor = useRef(0);
    const latestQuery = useRef({current: 1, size: 1, searchValue: ""});
    const pageLifetime = useRef<AbortController>();
    const pendingRead = useRef<AbortController>();
    const [pageData, setPageData] = React.useState<IPage<IProjectInfoManager>>({
        records: [],
        total: 0,
        current: 1,
        size: 1
    });

    const getProjectPageList = useCallback(async (params = latestQuery.current) => {
        if (!pageLifetime.current || !canOperate()) return;
        pendingRead.current?.abort();
        const request = new AbortController();
        pendingRead.current = request;
        const query = {...params};
        latestQuery.current = query;
        try {
            while (!request.signal.aborted) {
                const data = await baseApi.getProjectInfoPageList(query, {signal: request.signal});
                if (request.signal.aborted) return;
                const lastPage = Math.max(1, Math.ceil(data.total / query.size));
                if (query.current <= lastPage) {
                    pageAnchor.current = Math.min(pageAnchor.current, Math.max(0, data.total - 1));
                    setPageData(data);
                    return;
                }
                // 删除可能让当前页消失，按最新总数重新读取最后一个有效页。
                query.current = lastPage;
            }
        } finally {
            if (pendingRead.current === request) pendingRead.current = undefined;
        }
    }, [baseApi, canOperate]);


    const handleCreateProject = async () => {
        const signal = pageLifetime.current?.signal;
        if (!signal || !canOperate()) return;
        const id = await openProjectCreation(signal);
        if (id && !signal.aborted) await navigate(`/designer?id=${id}`);
    };

    const operateHandler = (id: string, type: string) => {
        if (!canOperate()) return;
        switch (type) {
            case 'edit':
                void navigate(`/designer?id=${id}`);
                break;
            case 'show':
                window.open(`/preview?${new URLSearchParams({id})}`, '_blank', 'noopener,noreferrer');
                break;
            case 'del':
                delIdRef.current = id;
                setDelDialog(true);
                break;
            case 'clone':
                cloneIdRef.current = id;
                setCloneDialog(true);
                break;
        }
    }

    const cancelDel = () => setDelDialog(false);

    const confirmClone = async () => {
        if (!canOperate()) return;
        try {
            const id = await trackWrite(baseApi.copyProject(cloneIdRef.current));
            if (!pageLifetime.current) return;
            if (!id) {
                globalMessage.error(<LocalizedText source='克隆失败'/>);
                return;
            }
            setCloneDialog(false);
            void getProjectPageList();
            globalMessage.success(<LocalizedText source='克隆成功'/>);
        } catch {
            if (pageLifetime.current) globalMessage.error(<LocalizedText source='克隆失败'/>);
        }
    };

    const cancelClone = () => setCloneDialog(false);

    const confirmDel = async () => {
        if (!canOperate()) return;
        try {
            const deleted = await trackWrite(baseApi.deleteProject(delIdRef.current));
            if (!pageLifetime.current) return;
            if (!deleted) {
                globalMessage.error(<LocalizedText source='删除失败'/>);
                return;
            }
            setDelDialog(false);
            await getProjectPageList();
        } catch {
            if (pageLifetime.current) globalMessage.error(<LocalizedText source='删除失败'/>);
        }
    }

    const pageChange = (page: number, displayedSize: number) => {
        const query = latestQuery.current;
        pageAnchor.current = (page - 1) * displayedSize;
        viewportRef.current?.scrollTo({top: 0});
        void getProjectPageList({...query, current: Math.floor(pageAnchor.current / query.size) + 1});
    };

    const doSearch = (value: string) => {
        pageAnchor.current = 0;
        viewportRef.current?.scrollTo({top: 0});
        void getProjectPageList({...latestQuery.current, current: 1, searchValue: value.trim()});
    };

    const changeView = (nextView: ProjectListView) => {
        if (nextView === view) return;
        setView(nextView);
        viewportRef.current?.scrollTo({top: 0});
        try {
            localStorage.setItem(PROJECT_LIST_VIEW_KEY, nextView);
        } catch {
            // The selected view still applies while this page is open.
        }
    };

    useEffect(() => {
        const lifetime = new AbortController();
        pageLifetime.current = lifetime;
        return () => {
            pageLifetime.current = undefined;
            lifetime.abort();
            pendingRead.current?.abort();
        };
    }, []);

    useEffect(() => {
        const viewport = viewportRef.current;
        const items = itemsRef.current;
        if (!viewport || !items) return;

        let firstLoad = true;
        const syncPageSize = () => {
            const layout = getComputedStyle(items);
            const columns = Number(layout.getPropertyValue("--project-grid-columns"));
            const rowHeight = parseFloat(layout.getPropertyValue("--project-row-budget"));
            const paginationHeight = parseFloat(layout.getPropertyValue("--project-pagination-space"));
            const rowGap = parseFloat(layout.rowGap);
            const borderHeight = parseFloat(layout.borderTopWidth) + parseFloat(layout.borderBottomWidth);
            const availableHeight = viewport.clientHeight - paginationHeight - borderHeight;
            const rows = Math.max(1, Math.floor((availableHeight + rowGap) / (rowHeight + rowGap)));
            const size = columns * rows;
            const query = latestQuery.current;
            if (!firstLoad && size === query.size) return;

            firstLoad = false;
            void getProjectPageList({...query, size, current: Math.floor(pageAnchor.current / size) + 1});
        };
        const observer = new ResizeObserver(syncPageSize);
        observer.observe(viewport);
        syncPageSize();
        return () => observer.disconnect();
    }, [getProjectPageList, view]);

    const renameProject = async (id: string, name: string) =>
        await trackWrite(baseApi.updateProject({id, name})) === true;

    return (
        <div className="project-list-container">
            <header className="project-list-header">
                <div className="project-list-heading">
                    <h1>{tx("项目列表")}</h1>
                    {pageData.total > 0 && (
                        <p className="project-list-total">
                            {tx("共 {total} 条").replace("{total}", String(pageData.total))}
                        </p>
                    )}
                </div>
                <div className="project-list-view-switch" role="group" aria-label={tx("项目视图")}>
                    <button type="button" aria-pressed={view === "cards"} aria-label={cardViewLabel} title={cardViewLabel}
                            onClick={() => changeView("cards")}>
                        <IconGrid size={16}/>
                    </button>
                    <button type="button" aria-pressed={view === "list"} aria-label={listViewLabel} title={listViewLabel}
                            onClick={() => changeView("list")}>
                        <IconList size={16}/>
                    </button>
                </div>
                <div className="project-list-actions">
                    <Input id={searchId}
                           label={tx("搜索项目")}
                           labelFor={searchId}
                           labelClassName="project-list-search-label"
                           placeholder={tx("搜索项目并回车")}
                           prefix={<IconSearch size={16}/>}
                           className="project-list-search-field"
                           controlClassName="project-list-search"
                           value={searchValue}
                           onChange={setSearchValue}
                           onPressEnter={(event) => doSearch(event.currentTarget.value)}/>
                    <Button type="primary"
                            icon={<IconPlus size={16}/>}
                            className="project-list-create-btn"
                            onClick={() => void handleCreateProject()}>{tx("新建项目")}</Button>
                </div>
            </header>
            <div className="project-list-viewport" ref={viewportRef}>
                <div className="project-list" data-view={view} ref={itemsRef}>
                    {pageData.records.length > 0 ? pageData.records.map((item) => (
                        <ProjectItem key={item.id} id={item.id!} name={item.name!}
                                     description={item.des}
                                     updatedAt={formatProjectDate(item.updateTime || item.createTime)}
                                     cover={item.cover}
                                     doOperate={operateHandler} canOperate={canOperate} navigate={navigate}
                                     renameProject={renameProject} translate={tx}/>
                    )) : (
                        <div className="project-list-empty">{tx("暂无项目")}</div>
                    )}
                </div>
                <Pagination className="project-list-pagination"
                            controlClassName="project-list-page"
                            size="sm"
                            current={pageData.current}
                            hideOnSinglePage
                            showSizeChanger={false}
                            pageSize={pageData.size}
                            total={pageData.total}
                            showTotal={(total, range) => tx(`第 ${range[0]}-${range[1]} 条，共 ${total} 条`)}
                            onChange={pageChange}/>
            </div>
            <DelProjectDialog visible={delDialog} onOk={confirmDel} onCancel={cancelDel} translate={tx}/>
            <CloneProjectDialog onOk={confirmClone} onCancel={cancelClone}
                                visible={cloneDialog} translate={tx}/>
        </div>
    );
})

export default ProjectList;
