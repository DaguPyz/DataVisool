/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useWorkbenchLocale, type WorkbenchPageServices} from "@/shared/workbench/pageServices.ts";
import {LocalizedText} from "@/i18n/LocalizedText.tsx";
import {observer} from "mobx-react";
import {useEffect, useMemo, useState} from "react";
import {Button, Empty, Input, Pagination} from "@datavisool/ui";
import {IconTrash, IconPencil, IconPhone, IconMail, IconUsers, IconPlus, IconSearch, IconShield} from "@datavisool/icons";
import {UserManagementStore, type IUser} from "./UserManagementStore.ts";
import UserPanel from "./UserPanel.tsx";
import styles from "./UserManagement.module.less";

const formatContact = (value?: string) => value?.trim() || "-";

const UserManagement = observer(({services}: {services: WorkbenchPageServices}) => {
    const {globalMessage} = services;
    useWorkbenchLocale(services);
    const tx = services.i18n.translate;
    const [userManagementStore] = useState(() => new UserManagementStore(services));

    const getDisplayName = (record: IUser) => record.name?.trim() || record.username?.trim() || tx("未命名用户");

    const getInitials = (record: IUser) => {
        const name = getDisplayName(record);
        return name.slice(0, 2).toUpperCase();
    };

    const {pageData} = userManagementStore;
    const {records, current, size, total} = pageData;
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [searchValue, setSearchValue] = useState<string>("");

    useEffect(() => {
        userManagementStore.init();
        return () => userManagementStore.destroy();
    }, [userManagementStore]);

    useEffect(() => {
        setSelectedIds((prev) => {
            const availableIds = new Set(records.map((item) => item.id).filter((id): id is string => Boolean(id)));
            return prev.filter((id) => availableIds.has(id));
        });
    }, [records]);

    const selectedCount = selectedIds.length;
    const isAllSelected = records.length > 0 && records.every((record) => record.id && selectedIds.includes(record.id));
    const contactReadyCount = useMemo(() => records.filter((record) => record.phone || record.email).length, [records]);

    const doSearch = (value?: string) => {
        const nextValue = value?.trim() ?? "";
        setSearchValue(nextValue);
        userManagementStore.searchValue = nextValue;
        userManagementStore.pageData.current = 1;
        userManagementStore.getList();
    };

    const toggleSelection = (id?: string) => {
        if (!id) return;
        setSelectedIds((prev) => prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]);
    };

    const toggleAll = () => {
        if (isAllSelected) {
            setSelectedIds([]);
            return;
        }
        setSelectedIds(records.map((item) => item.id).filter((id): id is string => Boolean(id)));
    };

    const openCreatePanel = () => {
        userManagementStore.setCurrentItem({});
        userManagementStore.setModalVisible(true);
    };

    const handleBatchDelete = () => {
        if (selectedIds.length === 0) {
            globalMessage.warning(<LocalizedText source="请选择要删除的用户"/>);
            return;
        }
        services.globalModal.confirm({
            title: <LocalizedText source="删除确认"/>,
            content: <LocalizedText source="确定删除选中的用户吗？删除后无法恢复，请谨慎操作。"/>,
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            onOk: async () => {
                if (!await userManagementStore.deleteUsers(selectedIds)) return false;
                setSelectedIds([]);
            },
        });
    };

    const handleDelete = (id?: string) => {
        if (!id) return;
        services.globalModal.confirm({
            title: <LocalizedText source="删除确认"/>,
            content: <LocalizedText source="确定删除该用户吗？删除后无法恢复，请谨慎操作。"/>,
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            onOk: async () => (await userManagementStore.deleteUsers([id])) || false,
        });
    };

    const doSubmit = (data: IUser) => {
        void userManagementStore.saveUser(data);
    };

    return (
        <div className={styles.userPage}>
            <header className={styles.pageHeader}>
                <div className={styles.headerTitleArea}>
                    <span className={styles.titleIcon} aria-hidden="true"><IconUsers size={22}/></span>
                    <div className={styles.titleText}>
                        <h1>{tx("用户管理")}</h1>
                        <p>{tx("维护系统账号、联系信息和角色授权，确保访问边界清晰可控。")}</p>
                    </div>
                </div>

                <div className={styles.headerTools}>
                    <Input
                        value={searchValue}
                        onChange={setSearchValue}
                        className={styles.searchInputField}
                        controlClassName={styles.searchInput}
                        placeholder={tx("搜索用户名 / 姓名 / 邮箱")}
                        prefix={<IconSearch size={18} color="#A7B4D6"/>}
                        onPressEnter={(event) => doSearch(event.currentTarget.value)}
                    />
                    <Button className={styles.createButton} type="primary" icon={<IconPlus size={18}/>} onClick={openCreatePanel}>
                        {tx("新建用户")}
                    </Button>
                    <Button className={styles.batchDeleteButton} type="default" icon={<IconTrash size={18}/>} onClick={handleBatchDelete}>
                        {tx("删除")}
                    </Button>
                </div>
            </header>

            <section className={styles.summaryBar}>
                <div className={styles.summaryItem}>
                    <span className={styles.summaryIcon}><IconUsers size={22}/></span>
                    <span>
                        <strong>{total}</strong>
                        <small>{tx("账户总数")}</small>
                    </span>
                </div>
                <div className={styles.summaryItem}>
                    <span className={styles.summaryIcon}><IconShield size={22}/></span>
                    <span>
                        <strong>{records.length}</strong>
                        <small>{tx("当前页用户")}</small>
                    </span>
                </div>
                <div className={styles.summaryItem}>
                    <span className={styles.summaryIcon}><IconMail size={22}/></span>
                    <span>
                        <strong>{contactReadyCount}</strong>
                        <small>{tx("已补充联系方式")}</small>
                    </span>
                </div>
                <div className={`${styles.summaryItem} ${selectedCount > 0 ? styles.summaryActive : ""}`}>
                    <span className={styles.summaryIcon}><IconTrash size={22}/></span>
                    <span>
                        <strong>{selectedCount}</strong>
                        <small>{tx("已选择")}</small>
                    </span>
                </div>
            </section>

            <main className={styles.pageBody}>
                <div className={styles.tableShell}>
                    <div className={`${styles.tableRow} ${styles.tableHead}`}>
                        <button
                            className={`${styles.checkbox} ${isAllSelected ? styles.checkboxChecked : ""}`}
                            type="button"
                            aria-label={tx("全选")}
                            onClick={toggleAll}
                        />
                        <div>{tx("用户")}</div>
                        <div>{tx("用户名")}</div>
                        <div>{tx("电话")}</div>
                        <div>{tx("邮箱")}</div>
                        <div>{tx("操作")}</div>
                    </div>

                    {records.length === 0 ? (
                        <div className={styles.emptyState}>
                            <Empty title={null} description={tx("暂无用户")}/>
                            <Button className={styles.createButton} type="primary" icon={<IconPlus size={16}/>} onClick={openCreatePanel}>
                                {tx("新建用户")}
                            </Button>
                        </div>
                    ) : records.map((record) => {
                        const checked = Boolean(record.id && selectedIds.includes(record.id));
                        return (
                            <div className={styles.tableRow} key={record.id}>
                                <button
                                    className={`${styles.checkbox} ${checked ? styles.checkboxChecked : ""}`}
                                    type="button"
                                    aria-label={tx("选择用户")}
                                    onClick={() => toggleSelection(record.id)}
                                />
                                <div className={styles.userCell}>
                                    <span className={styles.avatar}>{getInitials(record)}</span>
                                    <span className={styles.userMeta}>
                                        <strong title={getDisplayName(record)}>{getDisplayName(record)}</strong>
                                        <small>ID {record.id || "-"}</small>
                                    </span>
                                </div>
                                <div className={styles.textCell} title={record.username}>{formatContact(record.username)}</div>
                                <div className={styles.contactCell} title={record.phone}>
                                    <IconPhone size={16}/>
                                    <span>{formatContact(record.phone)}</span>
                                </div>
                                <div className={styles.contactCell} title={record.email}>
                                    <IconMail size={16}/>
                                    <span>{formatContact(record.email)}</span>
                                </div>
                                <div className={styles.actionGroup}>
                                    <button
                                        className={styles.actionButton}
                                        type="button"
                                        onClick={() => userManagementStore.doEditUserInfo(record.id!)}
                                    >
                                        <IconPencil size={16}/>
                                        {tx("编辑")}
                                    </button>
                                    <button
                                        className={`${styles.actionButton} ${styles.dangerAction}`}
                                        type="button"
                                        onClick={() => handleDelete(record.id)}
                                    >
                                        <IconTrash size={16}/>
                                        {tx("删除")}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>

                {total > 0 ? (
                    <div className={styles.paginationBar}>
                        <Pagination
                            current={current}
                            pageSize={size}
                            total={total}
                            showSizeChanger={false}
                            showTotal={(count, range) => tx(`第 ${range[0]}-${range[1]} 条，共 ${count} 条`)}
                            controlClassName={styles.pagination}
                            onChange={(page) => {
                                setSelectedIds([]);
                                userManagementStore.changeCurrentPage(page);
                            }}
                        />
                    </div>
                ) : null}
            </main>

            <UserPanel
                services={services}
                visible={userManagementStore.modalVisible}
                title={userManagementStore.currentItem.id ? tx("编辑用户") : tx("新增用户")}
                data={userManagementStore.currentItem as IUser}
                saving={userManagementStore.saving}
                onClose={() => { if (!userManagementStore.saving) userManagementStore.setModalVisible(false); }}
                onSubmitted={doSubmit}
            />
        </div>
    );
});

export default UserManagement;
