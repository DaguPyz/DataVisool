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
import {observer} from "mobx-react";
import {useEffect, useMemo, useState} from "react";
import {Button, Empty, Input, Pagination} from "@datavisool/ui";
import {IconTrash, IconPencil, IconPhone, IconMail, IconPlus, IconSearch} from "@datavisool/icons";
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
    const [view, setView] = useWorkbenchListView("datavisool-user-view", "list");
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

    const confirmDelete = async (ids: string[], batch: boolean) => {
        const releases = await services.post<{id: string; name: string; enabled: boolean}[]>('/api/user/releaseImpact', ids);
        if (!releases) return;
        let disable = false;
        services.globalModal.confirm({
            title: <LocalizedText source="删除确认"/>,
            content: <>
                <LocalizedText source={batch ? '确定删除选中的用户吗？删除后无法恢复，请谨慎操作。' : '确定删除该用户吗？删除后无法恢复，请谨慎操作。'}/>
                {releases.length > 0 && <>
                    <ul style={{maxHeight: 160, overflowY: 'auto'}}>
                        {releases.map(item => <li key={item.id}>{item.name}（{item.enabled ? '已启用' : '已停用'}）</li>)}
                    </ul>
                    <label>删除账号后，
                        <select defaultValue="keep" onChange={event => { disable = event.target.value === 'stop'; }}>
                            <option value="keep">保留原发布状态</option>
                            <option value="stop">停用全部发布</option>
                        </select>
                    </label>
                </>}
            </>,
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            onOk: async () => {
                if (!await userManagementStore.deleteUsers(ids, disable)) return false;
                if (batch) setSelectedIds([]);
            },
        });
    };

    const handleBatchDelete = () => {
        if (!selectedIds.length) return globalMessage.warning(<LocalizedText source="请选择要删除的用户"/>);
        void confirmDelete(selectedIds, true);
    };

    const handleDelete = (id?: string) => {
        if (id) void confirmDelete([id], false);
    };

    const doSubmit = (data: IUser) => {
        void userManagementStore.saveUser(data);
    };

    return (
        <div className={`${workbench.page} ${styles.userPage}`}>
            <WorkbenchManagementHeader
                title={tx("用户管理")} total={total} view={view} onViewChange={setView} translate={tx}
            >
                <Input
                    value={searchValue}
                    onChange={setSearchValue}
                    className={workbench.searchField}
                    controlClassName={workbench.searchControl}
                    placeholder={tx("搜索用户名 / 姓名 / 邮箱")}
                    prefix={<IconSearch size={16}/>}
                    onPressEnter={(event) => doSearch(event.currentTarget.value)}
                />
                <Button className={workbench.primaryButton} type="primary" icon={<IconPlus size={18}/>} onClick={openCreatePanel}>
                    {tx("新建用户")}
                </Button>
                <Button className={workbench.secondaryButton} type="default" icon={<IconTrash size={18}/>} onClick={handleBatchDelete}>
                    {tx("删除")}
                </Button>
            </WorkbenchManagementHeader>

            <dl className={styles.summaryBar}>
                <div><dt>{tx("当前页用户")}</dt><dd>{records.length}</dd></div>
                <div><dt>{tx("已补充联系方式")}</dt><dd>{contactReadyCount}</dd></div>
                <div data-selected={selectedCount > 0}><dt>{tx("已选择")}</dt><dd>{selectedCount}</dd></div>
            </dl>

            <main>
                <section className={`${workbench.tableFrame} ${styles.users}`} data-view={view}>
                    <div className={`${workbench.tableRow} ${workbench.tableHead}`}>
                        <button id="user-select-all" type="button" className={workbench.selectionButton}
                                aria-label={tx("全选")} aria-pressed={isAllSelected} onClick={toggleAll}/>
                        <label className={workbench.tableSelectLabel} htmlFor="user-select-all">{tx("全选")}</label>
                        <div>{tx("用户")}</div>
                        <div>{tx("用户名")}</div>
                        <div>{tx("电话")}</div>
                        <div>{tx("邮箱")}</div>
                        <div className={styles.actionsHeading}>{tx("操作")}</div>
                    </div>

                    <div className={workbench.tableRows}>
                        {records.length === 0 ? (
                            <div className={workbench.empty}>
                                <div>
                                    <Empty title={null} description={tx("暂无用户")}/>
                                    <Button className={workbench.primaryButton} type="primary" icon={<IconPlus size={16}/>}
                                            onClick={openCreatePanel}>
                                        {tx("新建用户")}
                                    </Button>
                                </div>
                            </div>
                        ) : records.map((record) => {
                            const checked = Boolean(record.id && selectedIds.includes(record.id));
                            return (
                                <article className={`${workbench.tableRow} ${workbench.record} ${styles.tableRow}`}
                                         key={record.id} data-selected={checked}>
                                    <button type="button" className={`${workbench.tableChoice} ${workbench.selectionButton}`}
                                            aria-label={tx("选择用户")} aria-pressed={checked}
                                            onClick={() => toggleSelection(record.id)}/>
                                    <div className={`${workbench.recordMain} ${workbench.tablePrimary}`}>
                                        <span className={workbench.recordIcon} aria-hidden="true">{getInitials(record)}</span>
                                        <div className={styles.userMeta}>
                                            <strong title={getDisplayName(record)}>{getDisplayName(record)}</strong>
                                            <small>ID {record.id || "-"}</small>
                                        </div>
                                    </div>
                                    <div className={workbench.tableData} data-label={tx("用户名")}>
                                        <div className={styles.detailValue} title={record.username}>{formatContact(record.username)}</div>
                                    </div>
                                    <div className={workbench.tableData} data-label={tx("电话")}>
                                        <div className={styles.contactCell} title={record.phone}>
                                            <IconPhone size={14}/>
                                            <span className={styles.detailValue}>{formatContact(record.phone)}</span>
                                        </div>
                                    </div>
                                    <div className={`${workbench.tableData} ${styles.emailCell}`} data-label={tx("邮箱")}>
                                        <div className={styles.contactCell} title={record.email}>
                                            <IconMail size={14}/>
                                            <span className={styles.detailValue}>{formatContact(record.email)}</span>
                                        </div>
                                    </div>
                                    <div className={workbench.recordActions}>
                                        <button type="button" className={workbench.actionPrimary}
                                                onClick={() => userManagementStore.doEditUserInfo(record.id!)}>
                                            <IconPencil size={16}/>
                                            {tx("编辑")}
                                        </button>
                                        <button type="button" className={workbench.actionDanger} onClick={() => handleDelete(record.id)}>
                                            <IconTrash size={16}/>
                                            {tx("删除")}
                                        </button>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </section>

                {total > 0 ? (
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
