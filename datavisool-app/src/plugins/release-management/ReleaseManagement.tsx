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
import {Button, Empty, Input, Pagination, Switch} from "@datavisool/ui";
import {IconTrash, IconPencil, IconLock, IconEye, IconSearch, IconSend, IconUnlock} from "@datavisool/icons";
import {useEffect, useState} from "react";
import type {KeyboardEvent} from "react";
import {observer} from "mobx-react";
import {ReleaseStore, type IReleaseProjectItem} from "./ReleaseStore.ts";
import ReleaseEditPanel from "./ReleaseEditPanel.tsx";
import {Base64Util} from "@datavisool/sdk";
import styles from "./ReleaseManagement.module.less";

const formatExpiration = (expirationDate: number | undefined, translate: (source: string) => string) => {
    return expirationDate ? `${expirationDate} ${translate("天")}` : translate("永久");
};

const getDescription = (record: IReleaseProjectItem, translate: (source: string) => string) => {
    return record.description?.trim() || record.des?.trim() || translate("未填写项目描述");
};

const ReleaseManagement = observer(({services}: {services: WorkbenchPageServices}) => {
    const {globalMessage} = services;
    const locale = useWorkbenchLocale(services);
    const tx = services.i18n.translate;
    const [releaseStore] = useState(() => new ReleaseStore(services));
    const {pageData} = releaseStore;
    const {records, current, size, total} = pageData;
    const [view, setView] = useWorkbenchListView("datavisool-release-view", "list");
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [releaseStates, setReleaseStates] = useState<Record<string, boolean>>({});

    useEffect(() => {
        releaseStore.init();
        return () => releaseStore.destroy();
    }, [releaseStore]);

    const isAllSelected = records.length > 0 && records.every(item => selectedIds.includes(item.id!));

    const doSearch = (value?: string) => {
        releaseStore.searchValue = value ?? "";
        releaseStore.getList();
    };

    const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key !== "Enter") return;
        doSearch((event.target as HTMLInputElement).value);
    };

    const toggleSelection = (id?: string) => {
        if (!id) return;
        setSelectedIds(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);
    };

    const toggleAll = () => {
        if (isAllSelected) {
            setSelectedIds([]);
            return;
        }
        setSelectedIds(records.map(item => item.id!).filter(Boolean));
    };

    const handleBatchDelete = () => {
        if (selectedIds.length === 0) {
            globalMessage.warning(<LocalizedText source="请选择要删除的项目"/>);
            return;
        }
        services.globalModal.confirm({
            title: <LocalizedText source="删除确认"/>,
            content: <LocalizedText source="确定删除选中的发布项目吗？删除后无法恢复，请谨慎操作！"/>,
            onOk: () => {
                releaseStore.doBatchDelete(selectedIds);
                setSelectedIds([]);
            },
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
        });
    };

    const handleDelete = (id?: string) => {
        if (!id) return;
        services.globalModal.confirm({
            title: <LocalizedText source="删除确认"/>,
            content: <LocalizedText source="确定删除已发布的项目嘛？删除后无法恢复，请谨慎操作！"/>,
            onOk: () => releaseStore.doBatchDelete([id]),
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
        });
    };

    const handlePreview = (id?: string) => {
        if (!id) return;
        const code = Base64Util.toBase64(id);
        window.open(`/release/${code}`, '_blank', 'noopener,noreferrer');
    };

    return (
        <div className={workbench.page}>
            <WorkbenchManagementHeader title={tx("发布管理")} total={total} view={view} onViewChange={setView} translate={tx}>
                <Input
                    className={workbench.searchField}
                    controlClassName={workbench.searchControl}
                    placeholder={tx("搜索已发布项目")}
                    prefix={<IconSearch size={16}/>}
                    onKeyDown={onSearchKeyDown}
                    onPressEnter={(e) => doSearch((e.target as HTMLInputElement).value)}
                />
                <Button className={workbench.secondaryButton} type="default" icon={<IconTrash size={16}/>}
                        onClick={handleBatchDelete}>
                    {tx("删除")}
                </Button>
            </WorkbenchManagementHeader>

            <main>
                <section className={`${workbench.tableFrame} ${styles.releases}`} data-view={view}>
                    <div className={`${workbench.tableRow} ${workbench.tableHead}`}>
                        <button id="release-select-all" type="button" className={workbench.selectionButton}
                                onClick={toggleAll} aria-label={tx("全选")} aria-pressed={isAllSelected}/>
                        <label className={workbench.tableSelectLabel} htmlFor="release-select-all">{tx("全选")}</label>
                        <div>{tx("名称")}</div>
                        <div>{tx("发布时间")}</div>
                        <div>{tx("有效期")}</div>
                        <div>{tx("加密状态")}</div>
                        <div>{tx("发布状态")}</div>
                        <div className={styles.actionsHeading}>{tx("操作")}</div>
                    </div>

                    <div className={workbench.tableRows}>
                        {records.length === 0 ? (
                            <div className={workbench.empty}>
                                <Empty title={null} description={tx("暂无发布项目")}/>
                            </div>
                        ) : records.map((record) => {
                            const id = record.id;
                            const checked = selectedIds.includes(id!);
                            const encrypted = !!record.encrypt;
                            const publishing = id ? releaseStates[id] ?? !!record.state : !!record.state;
                            const description = getDescription(record, tx);
                            const switchId = `release-status-${id}`;
                            return (
                                <article className={`${workbench.tableRow} ${workbench.record}`} key={id} data-selected={checked}>
                                    <button type="button" className={`${workbench.tableChoice} ${workbench.selectionButton}`}
                                            onClick={() => toggleSelection(id)} aria-label={tx("选择项目")} aria-pressed={checked}/>
                                    <div className={`${workbench.recordMain} ${workbench.tablePrimary}`}>
                                        <span className={workbench.recordIcon} aria-hidden="true"><IconSend size={19}/></span>
                                        <div className={workbench.recordText}>
                                            <h2 title={record.name}>{record.name || tx("未命名项目")}</h2>
                                            <p title={description}>{description}</p>
                                        </div>
                                    </div>
                                    <div className={`${workbench.tableData} ${styles.time}`} data-label={tx("发布时间")}>
                                        {record.updateTime || "--"}
                                    </div>
                                    <div className={workbench.tableData} data-label={tx("有效期")}>
                                        <span className={workbench.badge}>{formatExpiration(record.expirationDate, tx)}</span>
                                    </div>
                                    <div className={workbench.tableData} data-label={tx("加密状态")}>
                                        <span className={workbench.badge} data-tone={encrypted ? "positive" : undefined}>
                                            {encrypted ? <IconLock size={14}/> : <IconUnlock size={14}/>}
                                            {encrypted ? tx("已加密") : tx("未加密")}
                                        </span>
                                    </div>
                                    <div className={workbench.tableData} data-label={tx("发布状态")}>
                                        <div className={styles.publishCell}>
                                            <Switch
                                                id={switchId}
                                                controlClassName={styles.publishSwitch}
                                                switchSize="sm"
                                                value={publishing}
                                                onChange={(checked) => {
                                                    if (!record.id) return;
                                                    setReleaseStates(prev => ({...prev, [record.id!]: checked}));
                                                    releaseStore.updateReleaseState(record.id, checked);
                                                }}
                                            />
                                            <label htmlFor={switchId} data-active={publishing}>{publishing ? tx("发布中") : tx("已停用")}</label>
                                        </div>
                                    </div>
                                    <div className={workbench.recordActions}>
                                        <button type="button" className={workbench.actionPrimary} onClick={() => {
                                            releaseStore.setCurrentItem(record);
                                            releaseStore.setModalVisible(true);
                                        }}>
                                            <IconPencil size={16}/>
                                            {tx("编辑")}
                                        </button>
                                        <button type="button" onClick={() => handlePreview(id)}>
                                            <IconEye size={16}/>
                                            {tx("查看发布")}
                                        </button>
                                        <button type="button" className={workbench.actionDanger} onClick={() => handleDelete(id)}>
                                            <IconTrash size={16}/>
                                            {tx("删除")}
                                        </button>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </section>

                <div className={workbench.paginationBar}>
                    <Pagination
                        current={current}
                        pageSize={size}
                        total={total}
                        showSizeChanger={false}
                        showTotal={(count, range) => tx(`第 ${range[0]}-${range[1]} 条，共 ${count} 条`)}
                        controlClassName={workbench.pagination}
                        onChange={(page) => {
                            setSelectedIds([]);
                            releaseStore.changeCurrentPage(page);
                        }}
                    />
                </div>
            </main>

            {releaseStore.modalVisible && <ReleaseEditPanel store={releaseStore} translate={tx} locale={locale}/>}
        </div>
    );
});

export default ReleaseManagement;
