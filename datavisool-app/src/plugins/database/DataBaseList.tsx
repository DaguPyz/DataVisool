/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type {IDataSource} from "@/api/DatabaseTypes.ts";
import {useWorkbenchLocale, type WorkbenchPageServices} from "@/shared/workbench/pageServices.ts";
import {WorkbenchListViewSwitch} from "@/shared/workbench/WorkbenchListViewSwitch.tsx";
import {useWorkbenchListView, type WorkbenchListView} from "@/shared/workbench/useWorkbenchListView.ts";
import {LocalizedText} from "@datavisool/ui/basic";
import {useEffect, useId, useRef, useState} from "react";
import {observer} from "mobx-react";
import {IconCopy, IconTrash, IconPencil, IconLink, IconPlus, IconSearch} from "@datavisool/icons";
import {DataBaseStore} from "./DataBaseStore.ts";
import DataBasePanel from "./DataBasePanel.tsx";
import styles from "./DataBaseList.module.less";
import {Button, CheckBox, Empty, Input, Pagination} from "@datavisool/ui";
import titleEmblem from "./assets/database-title-emblem.webp";
import oracleLogo from "./assets/database-logo-oracle.webp";
import postgresqlLogo from "./assets/database-logo-postgresql.webp";
import mysqlLogo from "./assets/database-logo-mysql.webp";
import sqlserverLogo from "./assets/database-logo-sqlserver.webp";

type DataSourceTone = "oracle" | "postgresql" | "mysql" | "sqlserver" | "default";
const DATABASE_VIEW_KEY = "datavisool-database-view";

interface DataSourceMeta {
    label: string;
    icon: string;
    tone: DataSourceTone;
}

const normalizeType = (type?: string) => (type || "")
    .toLowerCase()
    .replace(/[\s_-]/g, "");

const getDataSourceMeta = (type: IDataSource["type"]): DataSourceMeta => {
    const normalizedType = normalizeType(type);

    if (normalizedType.includes("oracle")) {
        return {
            label: "Oracle",
            icon: oracleLogo,
            tone: "oracle",
        };
    }

    if (normalizedType.includes("postgres")) {
        return {
            label: "PostgreSQL",
            icon: postgresqlLogo,
            tone: "postgresql",
        };
    }

    if (normalizedType.includes("mysql")) {
        return {
            label: "MySQL",
            icon: mysqlLogo,
            tone: "mysql",
        };
    }

    if (normalizedType.includes("sqlserver") || normalizedType.includes("mssql")) {
        return {
            label: "SQL Server",
            icon: sqlserverLogo,
            tone: "sqlserver",
        };
    }

    return {
        label: type?.trim() || "",
        icon: titleEmblem,
        tone: "default",
    };
};

const DataBaseList = observer(({services}: {services: WorkbenchPageServices}) => {
    const {globalMessage} = services;
    useWorkbenchLocale(services);
    const tx = services.i18n.translate;
    const [dataSourceStore] = useState(() => new DataBaseStore(services));
    const [view, setView] = useWorkbenchListView(DATABASE_VIEW_KEY);
    const searchId = useId();
    const bodyRef = useRef<HTMLElement>(null);
    const editLabel = tx("编辑");
    const copyLabel = tx("复制");
    const testLabel = tx("测试");
    const deleteLabel = tx("删除");
    const {
        doBatchDelete,
        setModalVisible,
        doCreateOrUpdateDataSource,
        modalVisible,
        currentItem,
        copyItem,
        openDataSourceEditor,
        testConnect,
        pageData,
    } = dataSourceStore;
    const {records, current, size, total} = pageData;
    const [selectedIds, setSelectedIds] = useState<string[]>([]);

    useEffect(() => {
        dataSourceStore.init();
        return () => dataSourceStore.destroy();
    }, [dataSourceStore]);

    useEffect(() => {
        setSelectedIds((prev) => {
            const availableIds = new Set(records.map((item) => item.id).filter((id): id is string => Boolean(id)));
            return prev.filter((id) => availableIds.has(id));
        });
    }, [records]);

    const changePage = (page: number) => {
        bodyRef.current?.scrollTo({top: 0});
        dataSourceStore.changeCurrentPage(page);
    };

    const doSearch = (value?: string) => {
        dataSourceStore.searchValue = value?.trim() ?? "";
        changePage(1);
    };

    const changeView = (nextView: WorkbenchListView) => {
        if (nextView === view) return;
        setView(nextView);
        bodyRef.current?.scrollTo({top: 0});
    };

    const toggleSelection = (id: string) => {
        setSelectedIds((prev) => (
            prev.includes(id)
                ? prev.filter((item) => item !== id)
                : [...prev, id]
        ));
    };

    const updateSelection = (id: string, checked: boolean) => {
        setSelectedIds((prev) => (
            checked
                ? (prev.includes(id) ? prev : [...prev, id])
                : prev.filter((item) => item !== id)
        ));
    };

    const doDeleteDataSource = (id: string) => {
        services.globalModal.confirm({
            title: <LocalizedText source="删除确认"/>,
            content: <LocalizedText source="确定删除该数据库链接吗？"/>,
            onOk: () => doBatchDelete([id]),
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            width: 400,
        });
    };

    const doCopyDataSource = (id: string) => {
        services.globalModal.confirm({
            title: <LocalizedText source="复制确认"/>,
            content: <LocalizedText source="确定复制该数据库链接吗？"/>,
            onOk: () => copyItem(`/api/commonDatabase/copy/${id}`),
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            width: 400,
        });
    };

    const doBatchDeleteDataSource = () => {
        if (selectedIds.length === 0) {
            globalMessage.warning(<LocalizedText source="请选择要删除的数据源"/>);
            return;
        }

        services.globalModal.confirm({
            title: <LocalizedText source="删除确认"/>,
            content: <LocalizedText source="确定删除选中的数据库链接吗？删除后无法恢复，请谨慎操作！"/>,
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            onOk: () => {
                doBatchDelete(selectedIds);
                setSelectedIds([]);
            },
        });
    };

    const renderEditPanel = () => (
        <DataBasePanel
            visible={modalVisible}
            submitting={dataSourceStore.submitting}
            title={currentItem.id ? tx("编辑数据库链接") : tx("创建数据库连接")}
            translate={tx}
            data={currentItem}
            onClose={() => setModalVisible(false)}
            onSubmitted={doCreateOrUpdateDataSource}
        />
    );

    return (
        <div className={styles.databasePage}>
            <header className={styles.pageHeader}>
                <div className={styles.titleText}>
                    <h1>{tx("数据源管理")}</h1>
                    <p>{tx("共 {total} 条").replace("{total}", String(total))}</p>
                </div>

                <WorkbenchListViewSwitch value={view} onChange={changeView} label={tx("数据库视图")} translate={tx}/>
                <div className={styles.headerTools}>
                    <Input
                        id={searchId}
                        labelFor={searchId}
                        label={tx("搜索数据源名称/类型/描述")}
                        labelClassName={styles.visuallyHidden}
                        className={styles.searchInputField}
                        controlClassName={styles.searchInput}
                        placeholder={tx("搜索数据源名称/类型/描述")}
                        prefix={<IconSearch size={16} />}
                        onPressEnter={(event) => doSearch(event.currentTarget.value)}
                    />
                    <Button
                        className={styles.createButton}
                        type="primary"
                        icon={<IconPlus size={16} />}
                        onClick={() => setModalVisible(true)}
                    >
                        {tx("新建数据源")}
                    </Button>
                    <Button
                        className={styles.batchDeleteButton}
                        type="default"
                        icon={<IconTrash size={16} />}
                        onClick={doBatchDeleteDataSource}
                    >
                        {deleteLabel}
                    </Button>
                </div>
            </header>

            <main className={styles.pageBody} ref={bodyRef}>
                {records.length === 0 ? (
                    <div className={styles.emptyWrap}>
                        <Empty
                            size="lg"
                            title={tx("暂无数据源")}
                            action={(
                                <Button
                                    className={styles.createButton}
                                    type="primary"
                                    icon={<IconPlus size={16} />}
                                    onClick={() => setModalVisible(true)}
                                >
                                    {tx("新建数据源")}
                                </Button>
                            )}
                        />
                    </div>
                ) : (
                    <div className={styles.cardGrid} data-view={view}>
                        {records.map((item) => {
                            const id = item.id!;
                            const isSelected = selectedIds.includes(id);
                            const meta = getDataSourceMeta(item.type);
                            const name = item.name || tx("未命名数据源");
                            const typeLabel = meta.label || tx("数据库");

                            return (
                                <article
                                    key={id}
                                    className={`${styles.dataSourceCard} ${styles[meta.tone]} ${isSelected ? styles.selected : ""}`}
                                    onClick={() => toggleSelection(id)}
                                >
                                    <div className={styles.cardHeader}>
                                        <div className={styles.cardCheckbox} onClick={(event) => event.stopPropagation()}>
                                            <CheckBox
                                                value={isSelected}
                                                onChange={(checked) => updateSelection(id, checked)}
                                                text={tx("选择数据源 {name}").replace("{name}", name)}
                                            />
                                        </div>
                                        <div className={styles.tags}>
                                            <span className={styles.typeTag} title={typeLabel}>{typeLabel}</span>
                                            {item.allowSqlScript && (
                                                <span className={styles.scriptTag}>{tx("SQL脚本")}</span>
                                            )}
                                        </div>
                                    </div>

                                    <div className={styles.cardMain}>
                                        <img className={styles.vendorLogo} src={meta.icon} alt="" />
                                        <div className={styles.cardText}>
                                            <h2 title={name}>{name}</h2>
                                            {item.des?.trim() && <p title={item.des}>{item.des}</p>}
                                        </div>
                                    </div>

                                    <div className={styles.cardActions} onClick={(event) => event.stopPropagation()}>
                                        <button type="button" aria-label={editLabel} title={editLabel}
                                                onClick={() => openDataSourceEditor(id)}>
                                            <IconPencil size={16} />
                                            <span>{editLabel}</span>
                                        </button>
                                        <button type="button" aria-label={copyLabel} title={copyLabel}
                                                onClick={() => doCopyDataSource(id)}>
                                            <IconCopy size={16} />
                                            <span>{copyLabel}</span>
                                        </button>
                                        <button type="button" aria-label={testLabel} title={testLabel}
                                                onClick={() => testConnect(id)}>
                                            <IconLink size={16} />
                                            <span>{testLabel}</span>
                                        </button>
                                        <button type="button" aria-label={deleteLabel} title={deleteLabel}
                                                onClick={() => doDeleteDataSource(id)}>
                                            <IconTrash size={16} />
                                            <span>{deleteLabel}</span>
                                        </button>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}

                <Pagination
                    current={current}
                    pageSize={size}
                    total={total}
                    onChange={changePage}
                    size="sm"
                    hideOnSinglePage
                    showSizeChanger={false}
                    showTotal={(totalCount, range) => tx(`第 ${range[0]}-${range[1]} 条，共 ${totalCount} 条`)}
                    className={styles.paginationContainer}
                    controlClassName={styles.pagination}
                />
            </main>

            {renderEditPanel()}
        </div>
    );
});

export default DataBaseList;
