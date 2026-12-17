/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {WorkbenchManagementHeader} from "@/shared/workbench/WorkbenchManagementHeader";
import {useWorkbenchListView} from "@/shared/workbench/useWorkbenchListView";
import workbench from "@/shared/workbench/WorkbenchManagement.module.less";
import {useWorkbenchLocale, type WorkbenchPageServices} from "@/shared/workbench/pageServices.ts";
import {LocalizedText} from "@datavisool/ui/basic";
import {useEffect, useState} from "react";
import type {MouseEvent} from "react";
import {observer} from "mobx-react";
import {IconApi, IconCopy, IconTrash, IconPencil, IconPlus, IconSearch} from "@datavisool/icons";
import {ApiManagementStore, type ICommonApi} from "./ApiManagementStore.ts";
import ApiEditPanel from "./ApiEditPanel.tsx";
import styles from "./ApiManagement.module.less";
import {Button, Empty, Input, Pagination} from "@datavisool/ui";

const getMethod = (record: ICommonApi) => (record.method?.trim() || "GET").toUpperCase();

const ApiManagement = observer(({services}: {services: WorkbenchPageServices}) => {
    const {globalMessage} = services;
    const locale = useWorkbenchLocale(services);
    const tx = services.i18n.translate;
    const [apiManagementStore] = useState(() => new ApiManagementStore(services));

    const getDisplayName = (record: ICommonApi) => record.name?.trim() || tx("未命名API");

    const {doBatchDelete, copyItem, fetchAndEdit, pageData, setModalVisible} = apiManagementStore;
    const {records, current, size, total} = pageData;
    const [view, setView] = useWorkbenchListView("datavisool-api-view");
    const [selectedIds, setSelectedIds] = useState<string[]>([]);

    useEffect(() => {
        apiManagementStore.init();
        return () => apiManagementStore.destroy();
    }, [apiManagementStore]);

    useEffect(() => {
        setSelectedIds((prev) => {
            const availableIds = new Set(records.map((item) => item.id).filter((id): id is string => Boolean(id)));
            return prev.filter((id) => availableIds.has(id));
        });
    }, [records]);

    const doSearch = (value?: string) => {
        apiManagementStore.searchValue = value?.trim() ?? "";
        apiManagementStore.pageData.current = 1;
        apiManagementStore.getList();
    };

    const toggleSelection = (id?: string) => {
        if (!id) return;
        setSelectedIds((prev) => (
            prev.includes(id)
                ? prev.filter((item) => item !== id)
                : [...prev, id]
        ));
    };

    const copyUrl = (event: MouseEvent, value?: string) => {
        event.stopPropagation();
        const text = value?.trim();
        if (!text || !navigator.clipboard) return;
        navigator.clipboard.writeText(text).then(() => {
            globalMessage.success(<LocalizedText source="复制成功"/>);
        });
    };

    const createApi = () => {
        apiManagementStore.setCurrentItem({method: 'GET'});
        setModalVisible(true);
    };

    const editApi = (event: MouseEvent, id?: string) => {
        event.stopPropagation();
        if (!id) return;
        fetchAndEdit(`/api/commonApi/getCommonApi/${id}`);
    };

    const duplicateApi = (event: MouseEvent, id?: string) => {
        event.stopPropagation();
        if (!id) return;
        services.globalModal.confirm({
            title: <LocalizedText source="复制确认"/>,
            content: <LocalizedText source="确定复制该公共API吗？"/>,
            onOk: () => copyItem(`/api/commonApi/copy/${id}`),
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            width: 400,
        });
    };

    const deleteApi = (event: MouseEvent, id?: string) => {
        event.stopPropagation();
        if (!id) return;
        services.globalModal.confirm({
            title: <LocalizedText source="删除确认"/>,
            content: <LocalizedText source="确定删除该公共API吗？删除后无法恢复，请谨慎操作。"/>,
            onOk: () => doBatchDelete([id]),
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            width: 400,
        });
    };

    const handleBatchDelete = () => {
        if (selectedIds.length === 0) {
            globalMessage.warning(<LocalizedText source="请选择要删除的公共API"/>);
            return;
        }

        services.globalModal.confirm({
            title: <LocalizedText source="删除确认"/>,
            content: <LocalizedText source="确定删除选中的公共API吗？删除后无法恢复，请谨慎操作。"/>,
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            onOk: () => {
                doBatchDelete(selectedIds);
                setSelectedIds([]);
            },
        });
    };

    return (
        <div className={workbench.page}>
            <WorkbenchManagementHeader
                title={tx("API管理")} total={total} view={view} onViewChange={setView} translate={tx}
            >
                <Input
                    className={workbench.searchField}
                    controlClassName={workbench.searchControl}
                    placeholder={tx("搜索公共API")}
                    prefix={<IconSearch size={16}/>}
                    onPressEnter={(event) => doSearch(event.currentTarget.value)}
                />
                <Button
                    className={workbench.primaryButton}
                    type="primary"
                    icon={<IconPlus size={19} />}
                    onClick={createApi}
                >
                    {tx("新建API")}
                </Button>
                <Button
                    className={workbench.secondaryButton}
                    icon={<IconTrash size={19} />}
                    onClick={handleBatchDelete}
                >
                    {tx("删除")}
                </Button>
            </WorkbenchManagementHeader>

            <main>
                <section>
                    {records.length === 0 ? (
                        <div className={workbench.empty}>
                            <Empty title={null} description={tx("暂无公共API")}>
                                <Button className={workbench.primaryButton} type="primary" icon={<IconPlus size={16}/>}
                                        onClick={createApi}>
                                    {tx("新建API")}
                                </Button>
                            </Empty>
                        </div>
                    ) : (
                        <div className={workbench.collection} data-view={view}>
                            {records.map((record, index) => {
                                const id = record.id;
                                const method = getMethod(record);
                                const name = getDisplayName(record);
                                const isSelected = selectedIds.includes(id || "");

                                return (
                                    <article key={id || `${record.url}-${index}`} className={workbench.record}
                                             data-selectable="true" data-selected={isSelected} onClick={() => toggleSelection(id)}>
                                        <div className={workbench.recordHeader}>
                                            <button type="button"
                                                    className={`${workbench.recordChoice} ${workbench.selectionButton}`}
                                                    aria-label={tx("选择 API")} aria-pressed={isSelected}
                                                    onClick={event => { event.stopPropagation(); toggleSelection(id); }}/>
                                            <div className={workbench.recordTags}>
                                                <span className={`${workbench.badge} ${styles.methodTag}`} data-method={method}>{method}</span>
                                                <span className={workbench.badge} data-tone="positive">{tx("已发布")}</span>
                                            </div>
                                        </div>

                                        <div className={workbench.recordMain}>
                                            <span className={workbench.recordIcon} aria-hidden="true"><IconApi size={22}/></span>
                                            <div className={workbench.recordText}>
                                                <h2 title={name}>{name}</h2>
                                                <p title={record.url || ""}>{record.url || tx("未配置URL")}</p>
                                            </div>
                                            <button type="button" className={workbench.actionButton} aria-label={tx("复制URL")}
                                                    title={tx("复制URL")} onClick={(event) => copyUrl(event, record.url)}>
                                                <IconCopy size={16}/>
                                            </button>
                                        </div>

                                        <div className={workbench.recordActions}>
                                            <button type="button" className={workbench.actionPrimary} onClick={(event) => editApi(event, id)}>
                                                <IconPencil size={16}/>
                                                {tx("编辑")}
                                            </button>
                                            <button type="button" onClick={(event) => duplicateApi(event, id)}>
                                                <IconCopy size={16}/>
                                                {tx("复制")}
                                            </button>
                                            <button type="button" className={workbench.actionDanger} onClick={(event) => deleteApi(event, id)}>
                                                <IconTrash size={16}/>
                                                {tx("删除")}
                                            </button>
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    )}

                    <div className={workbench.paginationBar}>
                        <Pagination
                            current={current}
                            pageSize={size}
                            total={total}
                            onChange={(page) => apiManagementStore.changeCurrentPage(page)}
                            showSizeChanger={false}
                            showTotal={(totalCount, range) => tx(`第 ${range[0]}-${range[1]} 条，共 ${totalCount} 条`)}
                            controlClassName={workbench.pagination}
                        />
                    </div>
                </section>
            </main>

            {apiManagementStore.modalVisible && (
                <ApiEditPanel store={apiManagementStore} services={services} locale={locale}/>
            )}
        </div>
    );
});

export default ApiManagement;
