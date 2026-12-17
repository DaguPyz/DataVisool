/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {ResourceDeletionImpact} from '@/shared/components/ResourceDeletionImpact.tsx';
import {WorkbenchManagementHeader} from "@/shared/workbench/WorkbenchManagementHeader";
import {useWorkbenchListView} from "@/shared/workbench/useWorkbenchListView";
import workbench from "@/shared/workbench/WorkbenchManagement.module.less";
import {observer} from "mobx-react";
import {ChangeEvent, DragEvent, useEffect, useRef, useState} from "react";
import {Button, Dialog, Empty, Input, Pagination, Select} from "@datavisool/ui";
import {IconCheck, IconX, IconCode, IconTrash, IconChevronDown, IconEarth, IconPencil, IconLink, IconPlus, IconSearch, IconSwap} from "@datavisool/icons";
import {DynamicScriptManagementStore, type IDynamicScript} from "./DynamicScriptManagementStore.ts";
import styles from "./DynamicScriptList.module.less";
import waveBg from "./assets/dynamic-script-wave.webp";
import {useWorkbenchLocale, type ResourcePageServices} from "@/shared/workbench/pageServices.ts";
import {LocalizedText} from "@datavisool/ui/basic";
import type {DynamicScriptListProps} from "@datavisool/sdk/plugin/contracts/dynamicScripts";
import {useDataVisoolUITranslate} from "@datavisool/ui/basic";

function LocalizedInput({source, ...props}: {source: string; defaultValue?: string; onChange: (value: string) => void}) {
    const tx = useDataVisoolUITranslate();
    return <Input {...props} placeholder={tx(source)}/>;
}

const DynamicScriptList = observer(({projectId, title, variant, services, workbenchPage}: DynamicScriptListProps & {
    services: ResourcePageServices;
    workbenchPage?: boolean;
}) => {
    const {globalMessage} = services;
    useWorkbenchLocale(services);
    const tx = services.i18n.translate;
    const [scriptManagementStore] = useState(() => new DynamicScriptManagementStore(services));
    const getScriptTitle = (record: IDynamicScript) => record.name?.trim() || tx("未命名脚本");
    const getScriptUrl = (record: IDynamicScript) => record.url?.trim() || tx("暂无脚本地址");
    const {
        setModalVisible,
        setCurrentItem,
        currentItem,
        modalVisible,
        fileList,
        saving,
        setFileList,
        saveOrUpdateDynamicScript
    } = scriptManagementStore;
    const {records, current, size, total} = scriptManagementStore.pageData;
    const [view, setView] = useWorkbenchListView("datavisool-dynamic-script-view");
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        scriptManagementStore.init(projectId);
        return () => scriptManagementStore.destroy();
    }, [projectId, scriptManagementStore]);

    useEffect(() => {
        setSelectedIds((prev) => {
            const availableIds = new Set(records.map((item) => item.id).filter((id): id is string => Boolean(id)));
            const retainedIds = prev.filter((id) => availableIds.has(id));
            if (retainedIds.length > 0) return retainedIds;
            const firstId = records[0]?.id;
            return firstId ? [firstId] : [];
        });
    }, [records]);

    const doSearch = (value?: string) => {
        scriptManagementStore.searchValue = value?.trim() ?? "";
        scriptManagementStore.pageData.current = 1;
        scriptManagementStore.getList();
    };

    const toggleSelection = (id: string) => {
        setSelectedIds((prev) => (
            prev.includes(id)
                ? prev.filter((item) => item !== id)
                : [...prev, id]
        ));
    };

    const handleBatchDelete = () => {
        const visibleSelection = selectedIds.filter(id => records.some(record => record.id === id));
        if (visibleSelection.length === 0) {
            globalMessage.warning(<LocalizedText source="请选择要删除的项目"/>);
            return;
        }

        services.globalModal.confirm({
            title: <LocalizedText source="删除脚本"/>,
            content: <ResourceDeletionImpact assets={services.assets} type="SCRIPT" ids={visibleSelection}/>,
            tone: 'danger',
            okText: <LocalizedText source="删除"/>,
            cancelText: <LocalizedText source="取消"/>,
            okType: 'danger',
            onOk: async () => {
                if (!await scriptManagementStore.deleteScripts(visibleSelection)) return false;
                setSelectedIds([]);
            },
        });
    };

    const handleDelete = (id: string) => {
        services.globalModal.confirm({
            title: <LocalizedText source="删除脚本"/>,
            content: <ResourceDeletionImpact assets={services.assets} type="SCRIPT" ids={[id]}/>,
            tone: 'danger',
            okText: <LocalizedText source="删除"/>,
            cancelText: <LocalizedText source="取消"/>,
            okType: 'danger',
            onOk: () => scriptManagementStore.deleteScripts([id]),
        });
    };

    const handleEditName = (record: IDynamicScript) => {
        const {id} = record;
        if (!id) return;
        let name = record.name ?? '';
        services.globalModal.confirm({
            title: <LocalizedText source="修改脚本名称"/>,
            content: <div className={styles.renameContent}>
                <LocalizedInput
                    source="请输入脚本名称"
                    defaultValue={name}
                    onChange={(value) => { name = value; }}
                />
            </div>,
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            onOk: () => {
                if (!name.trim()) {
                    globalMessage.error(<LocalizedText source="请输入脚本名称"/>);
                    return false;
                }
                return scriptManagementStore.renameScript(id, name);
            }
        });
    };

    const renderCard = (record: IDynamicScript) => {
        const id = record.id!;
        const isSelected = selectedIds.includes(id);
        const isRemote = record.type === "REMOTE";
        const iconSize = workbenchPage ? 22 : 34;
        const icon = (
            <div className={workbenchPage ? workbench.recordIcon : `${styles.scriptIcon} ${isRemote ? styles.remoteIcon : styles.localIcon}`}>
                {isRemote ? <IconEarth size={iconSize}/> : <IconCode size={iconSize}/>}
            </div>
        );
        const text = (
            <div className={workbenchPage ? workbench.recordText : styles.cardTitleBlock}>
                <h2 title={getScriptTitle(record)}>{getScriptTitle(record)}</h2>
                <p title={getScriptUrl(record)}>{getScriptUrl(record)}</p>
            </div>
        );
        const selection = (
            <button
                className={workbenchPage ? `${workbench.recordChoice} ${workbench.selectionButton}`
                    : `${styles.selectBox} ${isSelected ? styles.selectBoxActive : ""}`}
                type="button"
                aria-label={isSelected ? tx("取消选择") : tx("选择脚本")}
                aria-pressed={isSelected}
                onClick={(event) => {
                    event.stopPropagation();
                    toggleSelection(id);
                }}
            >
                {!workbenchPage && isSelected && <IconCheck size={18}/>}
            </button>
        );
        const tags = (
            <div className={workbenchPage ? workbench.recordTags : styles.tagRow}>
                <span className={workbenchPage ? workbench.badge : isRemote ? styles.remoteTag : styles.localTag}
                      data-tone={isRemote ? "accent" : "positive"}>
                    {isRemote ? tx("在线脚本") : tx("本地脚本")}
                </span>
            </div>
        );

        return (
            <article key={id} className={workbenchPage ? workbench.record : `${styles.scriptCard} ${isSelected ? styles.selectedCard : ""}`}
                     data-selectable="true" data-selected={isSelected} onClick={() => toggleSelection(id)}>
                {workbenchPage ? <>
                    <div className={workbench.recordHeader}>{selection}{tags}</div>
                    <div className={workbench.recordMain}>{icon}{text}</div>
                </> : <>
                    <div className={styles.cardHeader}>{icon}{text}{selection}</div>
                    {tags}
                    <div className={styles.cardDivider}/>
                </>}
                <div className={workbenchPage ? workbench.recordActions : styles.cardActions}
                     onClick={(event) => event.stopPropagation()}>
                    <button type="button" className={workbenchPage ? workbench.actionPrimary : undefined} onClick={() => handleEditName(record)}>
                        <IconPencil size={workbenchPage ? 16 : 19}/>
                        {tx("编辑")}
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setCurrentItem({id: record.id, type: record.type});
                            setModalVisible(true);
                        }}
                    >
                        <IconSwap size={workbenchPage ? 16 : 19}/>
                        {tx("替换")}
                    </button>
                    <button type="button" className={workbenchPage ? workbench.actionDanger : styles.deleteAction}
                            onClick={() => handleDelete(id)}>
                        <IconTrash size={workbenchPage ? 16 : 19}/>
                        {tx("删除")}
                    </button>
                </div>
            </article>
        );
    };

    const handleScriptTypeChange = (nextType: "REMOTE" | "LOCAL") => {
        if (saving) return;
        setCurrentItem({
            ...currentItem,
            type: nextType,
            url: nextType === "REMOTE" ? currentItem.url : undefined,
            scriptFile: undefined
        });
        setFileList([]);
    };

    const handleScriptTypeSelectChange = (value: string | number | Array<string | number>) => {
        const nextType = Array.isArray(value) ? value[0] : value;
        if (nextType === "REMOTE" || nextType === "LOCAL") {
            handleScriptTypeChange(nextType);
        }
    };

    const setScriptFile = (file?: File) => {
        if (!file || saving) return;
        const jsMimeTypes = ["text/javascript", "application/javascript", "application/x-javascript", ""];
        if (!file.name.endsWith(".js") || !jsMimeTypes.includes(file.type)) {
            globalMessage.error(<LocalizedText source="请上传js文件"/>);
            return;
        }

        setCurrentItem({
            ...currentItem,
            name: file.name,
            scriptFile: file
        });
        setFileList([{
            name: file.name,
            uid: `${Date.now()}`
        }]);
    };

    const clearScriptFile = () => {
        setCurrentItem({
            ...currentItem,
            name: undefined,
            scriptFile: undefined
        });
        setFileList([]);
    };

    const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
        setScriptFile(event.target.files?.[0]);
        event.target.value = "";
    };

    const handleFileDrop = (event: DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        setScriptFile(event.dataTransfer.files?.[0]);
    };

    const renderEditModal = () => (
        <Dialog
            open={modalVisible}
            onClose={() => { if (!saving) setModalVisible(false); }}
            className={`${styles.dynamicScriptModal} ${variant === "resource" ? styles.resourceDynamicScriptModal : ""}`}
            bodyClassName={`${styles.dynamicScriptModalBody} ${variant === "resource" ? styles.resourceDynamicScriptModalBody : ""}`}
            mask
            maskClosable={false}
            centered
            hideHeader
            width="min(784px, calc(100vw - 180px))"
        >
            <div className={styles.modalHeader}>
                <span className={styles.modalHeaderIcon} aria-hidden="true">
                    <IconCode size={24}/>
                </span>
                <div className={styles.modalHeaderCopy}>
                <div className={styles.modalTitle}>{currentItem.id ? tx("替换动态脚本") : tx("添加动态脚本")}</div>
                    <div className={styles.modalSubtitle}>
                        {currentItem.id ? tx("选择脚本类型并替换现有动态脚本") : tx("选择脚本类型并输入脚本链接或 CDN 地址")}
                    </div>
                </div>
            </div>

            <div className={styles.modalForm}>
                <div className={styles.modalField}>
                    <div className={styles.modalFieldLabel}>
                        <span>{tx("脚本类型")}</span>
                        <span className={styles.modalHelpIcon}>?</span>
                    </div>
                    <Select
                        disabled={!!currentItem.id || saving}
                        options={[
                            {label: tx("在线脚本"), value: "REMOTE"},
                            {label: tx("本地脚本"), value: "LOCAL"}
                        ]}
                        value={currentItem.type}
                        onChange={handleScriptTypeSelectChange}
                        className={styles.typeSelect}
                        controlClassName={styles.typeSelectControl}
                        panelClassName={`${styles.typeSelectPanel} ${variant === "resource" ? styles.resourceTypeSelectPanel : ""}`}
                        prefix={<IconCode size={22}/>}
                        suffixIcon={<IconChevronDown size={18}/>}
                        block
                    />
                </div>

                {currentItem.type === "REMOTE" ? (
                    <div className={styles.modalField}>
                        <div className={styles.modalFieldLabel}>{tx("脚本链接或 CDN 地址")}</div>
                        <Input
                            value={currentItem.url}
                            disabled={saving}
                            onChange={(value) => {
                                const scriptName = value.split("/").pop();
                                setCurrentItem({
                                    ...currentItem,
                                    url: value,
                                    name: scriptName
                                });
                            }}
                            controlClassName={styles.urlInputControl}
                            prefix={<IconLink size={22}/>}
                            allowClear
                            maxLength={500}
                            autoComplete="off"
                            className={styles.urlInput}
                            placeholder={tx("请输入脚本链接或 CDN 地址")}
                        />
                    </div>
                ) : (
                    <div className={styles.modalField}>
                        <div className={styles.modalFieldLabel}>{tx("本地脚本文件")}</div>
                        <div
                            className={styles.localUploadArea}
                            role="button"
                            tabIndex={saving ? -1 : 0}
                            aria-disabled={saving}
                            onClick={() => { if (!saving) fileInputRef.current?.click(); }}
                            onDragOver={(event) => event.preventDefault()}
                            onDrop={handleFileDrop}
                            onKeyDown={(event) => {
                                if (saving) return;
                                if (event.key === "Enter" || event.key === " ") {
                                    event.preventDefault();
                                    fileInputRef.current?.click();
                                }
                            }}
                        >
                            <input
                                ref={fileInputRef}
                                className={styles.fileInput}
                                type="file"
                                disabled={saving}
                                accept=".js,text/javascript,application/javascript,application/x-javascript"
                                onChange={handleFileChange}
                            />
                            <IconCode size={22}/>
                            <span>{tx("点击或拖拽上传 JavaScript 文件")}</span>
                        </div>
                        {fileList.length > 0 ? (
                            <div className={styles.selectedFileList}>
                                {fileList.map((file) => (
                                    <div className={styles.selectedFileItem} key={file.uid}>
                                        <IconCode size={18}/>
                                        <span className={styles.selectedFileName} title={file.name}>{file.name}</span>
                                        <button type="button" disabled={saving} onClick={clearScriptFile} aria-label={tx("移除已选择文件")}>
                                            <IconX size={16}/>
                                        </button>
                                    </div>
                                ))}
                            </div>
                        ) : null}
                    </div>
                )}
            </div>

            <div className={styles.dynamicScriptModalFooter}>
                <Button
                    key="cancel"
                    type="default"
                    className={styles.modalCancelButton}
                    onClick={() => setModalVisible(false)}
                    disabled={saving}
                >
                    {tx("取消")}
                </Button>
                <Button
                    key="ok"
                    type="primary"
                    className={styles.modalSubmitButton}
                    onClick={() => saveOrUpdateDynamicScript()}
                    loading={saving}
                    disabled={saving}
                >
                    {currentItem.id ? tx("替换") : tx("添加")}
                </Button>
            </div>
        </Dialog>
    );

    const pageTitle = tx(title || "动态脚本管理");
    const createClass = workbenchPage ? workbench.primaryButton : styles.createButton;
    const toolbar = <>
        <Input
            className={workbenchPage ? workbench.searchField : styles.searchInputField}
            controlClassName={workbenchPage ? workbench.searchControl : styles.searchInput}
            placeholder={tx("搜索动态脚本")}
            prefix={workbenchPage ? <IconSearch size={16}/> : <IconSearch size={19} color="#9aaad0"/>}
            onPressEnter={(event) => doSearch(event.currentTarget.value)}
        />
        <Button className={createClass} type="primary" icon={<IconPlus size={workbenchPage ? 18 : 22}/>}
                onClick={() => setModalVisible(true)}>
            {tx("创建")}
        </Button>
        <Button className={workbenchPage ? workbench.secondaryButton : styles.batchDeleteButton}
                type="default" icon={<IconTrash size={18}/>} onClick={handleBatchDelete}>
            {tx("删除")}
        </Button>
    </>;

    return (
        <div className={workbenchPage ? workbench.page : `${styles.dynamicScriptPage} ${variant === "resource" ? styles.resourceManagementPage : ""}`}>
            {workbenchPage ? (
                <WorkbenchManagementHeader title={pageTitle} total={total} view={view} onViewChange={setView} translate={tx}>
                    {toolbar}
                </WorkbenchManagementHeader>
            ) : <>
                <img className={styles.waveBackground} src={waveBg} alt=""/>
                <header className={styles.pageHeader}>
                    <div className={styles.headerTitleArea}>
                        <span className={styles.titleIcon}><IconCode size={56} color="#6e8dff"/></span>
                        <div className={styles.titleText}>
                            <h1>{pageTitle}</h1>
                            <p>{tx("集中管理和维护所有动态脚本，灵活配置与高效执行")}</p>
                        </div>
                    </div>
                    <div className={styles.headerTools}>{toolbar}</div>
                </header>
            </>}

            <main className={workbenchPage ? undefined : styles.pageBody}>
                {records.length === 0 ? (
                    <div className={workbenchPage ? workbench.empty : styles.emptyWrap}>
                        <Empty title={null} description={tx("暂无动态脚本")}>
                            <Button
                                className={createClass}
                                type="primary"
                                icon={<IconPlus size={18}/>}
                                onClick={() => setModalVisible(true)}
                            >
                                {tx("创建")}
                            </Button>
                        </Empty>
                    </div>
                ) : (
                    <div className={workbenchPage ? workbench.collection : styles.scriptGrid} data-view={workbenchPage ? view : undefined}>
                        {records.map(renderCard)}
                    </div>
                )}

                <div className={workbenchPage ? workbench.paginationBar : styles.paginationContainer}>
                    <Pagination
                        current={current}
                        pageSize={size}
                        total={total}
                        onChange={(page) => scriptManagementStore.changeCurrentPage(page)}
                        showSizeChanger={false}
                        showTotal={(totalCount, range) => tx(`第 ${range[0]}-${range[1]} 条，共 ${totalCount} 条`)}
                        controlClassName={workbenchPage ? workbench.pagination : styles.pagination}
                    />
                </div>
            </main>

            {renderEditModal()}
        </div>
    );
});

export default DynamicScriptList;
