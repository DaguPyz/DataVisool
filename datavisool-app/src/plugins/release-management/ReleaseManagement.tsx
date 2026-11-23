/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useWorkbenchLocale, type WorkbenchPageServices} from "@/shared/workbench/pageServices.ts";
import {LocalizedText} from "@/i18n/LocalizedText.tsx";
import {Button, Empty, Input, Pagination, Switch} from "@datavisool/ui";
import {Delete, Edit, Lock, PreviewOpen, Search, Send, Sort, Unlock} from "@icon-park/react";
import {useEffect, useState} from "react";
import type {KeyboardEvent} from "react";
import {globalModal} from "@datavisool/ui";
import {globalMessage} from "@datavisool/ui";
import {observer} from "mobx-react";
import {ReleaseStore, type IReleaseProjectItem} from "./ReleaseStore.ts";
import ReleaseEditPanel from "./ReleaseEditPanel.tsx";
import {Base64Util} from "@datavisool/sdk";
import styles from "./ReleaseManagement.module.less";
import {withDesktopWebviewUserAgent} from "@/util/WebviewUserAgentUtil.ts";
import {isTauriRuntime, openDesktopWebview} from "@/util/TauriCompatUtil.ts";
import waveThumb from "./assets/release-thumb-wave.webp";
import docThumb from "./assets/release-thumb-doc.webp";
import bottomWave from "./assets/release-bottom-wave.webp";

const formatExpiration = (expirationDate: number | undefined, translate: (source: string) => string) => {
    return expirationDate ? `${expirationDate} ${translate("天")}` : translate("永久");
};

const getDescription = (record: IReleaseProjectItem, translate: (source: string) => string) => {
    return record.description?.trim() || record.des?.trim() || translate("未填写项目描述");
};

const ReleaseManagement = observer(({services}: {services: WorkbenchPageServices}) => {
    const locale = useWorkbenchLocale(services);
    const tx = services.i18n.translate;
    const [releaseStore] = useState(() => new ReleaseStore(services));
    const {pageData} = releaseStore;
    const {records, current, size, total} = pageData;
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
            globalMessage.messageApi?.warning(<LocalizedText source="请选择要删除的项目"/>);
            return;
        }
        globalModal.modalApi?.confirm({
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
        globalModal.modalApi?.confirm({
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
        const isTauri = isTauriRuntime();
        if (isTauri) {
            void openDesktopWebview(`release-${id}`, withDesktopWebviewUserAgent({
                url: `/release/${code}`,
                title: "DataVisool Release",
                decorations: false,
                fullscreen: true
            }));
        } else {
            window.open(`/release/${code}`, "_blank");
        }
    };

    return (
        <div className={styles.releasePage}>
            <div className={styles.header}>
                <div className={styles.titleGroup}>
                    <span className={styles.titleIcon} aria-hidden="true">
                        <Send theme="outline" size={24} fill="currentColor" />
                    </span>
                    <div>
                        <h1>{tx("发布管理")}</h1>
                        <p>{tx("统一管理和发布系统中的项目，确保稳定交付与高效协作")}</p>
                    </div>
                </div>
                <div className={styles.toolbar}>
                    <Input
                        className={styles.searchInputField}
                        controlClassName={styles.searchInput}
                        placeholder={tx("搜索已发布项目")}
                        prefix={<Search size={20} color={"#A9B7D9"}/>}
                        onKeyDown={onSearchKeyDown}
                        onPressEnter={(e) => doSearch((e.target as HTMLInputElement).value)}
                    />
                    <Button className={styles.batchDeleteButton} type="default" onClick={handleBatchDelete}>
                        <Delete size={18}/>
                        {tx("删除")}
                    </Button>
                </div>
            </div>

            <section className={styles.tablePanel}>
                <div className={styles.tableScroll}>
                    <div className={`${styles.tableRow} ${styles.tableHead}`}>
                        <button
                            className={`${styles.checkbox} ${isAllSelected ? styles.checkboxChecked : ""}`}
                            onClick={toggleAll}
                            aria-label={tx("全选")}
                        />
                        <div className={styles.nameColumn}>{tx("名称")}</div>
                        <div className={styles.dateColumn}>
                            {tx("发布时间")}
                            <Sort size={14}/>
                        </div>
                        <div>{tx("有效期")}</div>
                        <div>{tx("加密状态")}</div>
                        <div>{tx("发布状态")}</div>
                        <div>{tx("操作")}</div>
                    </div>

                    <div className={styles.tableBody}>
                        {records.length === 0 ? (
                            <div className={styles.emptyState}>
                                <Empty title={null} description={tx("暂无发布项目")}/>
                            </div>
                        ) : records.map((record, index) => {
                            const id = record.id;
                            const checked = selectedIds.includes(id!);
                            const encrypted = !!record.encrypt;
                            const publishing = id ? releaseStates[id] ?? !!record.state : !!record.state;
                            const thumb = index % 2 === 0 ? waveThumb : docThumb;
                            return (
                                <div className={styles.tableRow} key={id}>
                                    <button
                                        className={`${styles.checkbox} ${checked ? styles.checkboxChecked : ""}`}
                                        onClick={() => toggleSelection(id)}
                                        aria-label={tx("选择项目")}
                                    />
                                    <div className={styles.projectCell}>
                                        <img className={styles.projectThumb} src={thumb} alt=""/>
                                        <div className={styles.projectMeta}>
                                            <div className={styles.projectName} title={record.name}>{record.name || tx("未命名项目")}</div>
                                            <div className={styles.projectDesc} title={getDescription(record, tx)}>{getDescription(record, tx)}</div>
                                        </div>
                                    </div>
                                    <div className={styles.timeText}>{record.updateTime || "--"}</div>
                                    <div>
                                        <span className={styles.expirationBadge}>{formatExpiration(record.expirationDate, tx)}</span>
                                    </div>
                                    <div>
                                        <span className={`${styles.encryptBadge} ${encrypted ? styles.encrypted : styles.unencrypted}`}>
                                            {encrypted ? <Lock size={16}/> : <Unlock size={16}/>}
                                            {encrypted ? tx("已加密") : tx("未加密")}
                                        </span>
                                    </div>
                                    <div className={styles.publishCell}>
                                        <span className={styles.publishText}>{publishing ? tx("发布中") : tx("已停用")}</span>
                                        <Switch
                                            controlClassName={styles.publishSwitch}
                                            switchSize="sm"
                                            value={publishing}
                                            onChange={(checked) => {
                                                if (!record.id) return;
                                                setReleaseStates(prev => ({...prev, [record.id!]: checked}));
                                                releaseStore.updateReleaseState(record.id, checked);
                                            }}
                                        />
                                    </div>
                                    <div className={styles.actionGroup}>
                                        <button
                                            className={styles.actionButton}
                                            onClick={() => {
                                                releaseStore.setCurrentItem(record);
                                                releaseStore.setModalVisible(true);
                                            }}
                                        >
                                            <Edit size={16}/>
                            {tx("编辑")}
                                        </button>
                                        <button className={styles.actionButton} onClick={() => handlePreview(id)}>
                                            <PreviewOpen size={17}/>
                            {tx("查看发布")}
                                        </button>
                                        <button className={`${styles.actionButton} ${styles.dangerAction}`} onClick={() => handleDelete(id)}>
                                            <Delete size={16}/>
                            {tx("删除")}
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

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
                            releaseStore.changeCurrentPage(page);
                        }}
                    />
                </div>
            </section>

            <img className={styles.bottomWave} src={bottomWave} alt=""/>
            {releaseStore.modalVisible && <ReleaseEditPanel store={releaseStore} translate={tx} locale={locale}/>}
        </div>
    );
});

export default ReleaseManagement;
