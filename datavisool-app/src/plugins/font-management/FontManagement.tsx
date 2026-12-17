/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {ResourceDeletionImpact} from '@/shared/components/ResourceDeletionImpact.tsx';
import {WorkbenchManagementHeader} from "@/shared/workbench/WorkbenchManagementHeader";
import {useWorkbenchListView} from "@/shared/workbench/useWorkbenchListView";
import workbench from "@/shared/workbench/WorkbenchManagement.module.less";
import {useWorkbenchLocale, type ResourcePageServices} from "@/shared/workbench/pageServices.ts";
import {LocalizedText} from "@datavisool/ui/basic";
import {useDataVisoolUITranslate} from "@datavisool/ui/basic";
import {useEffect, useRef, useState} from "react";
import type {ChangeEvent, DragEvent, KeyboardEvent, MouseEvent} from "react";
import {observer} from "mobx-react";
import {IconTrash, IconPencil, IconSearch, IconUpload} from "@datavisool/icons";
import {Button, CheckBox, Dialog, Empty, Input, Pagination} from "@datavisool/ui";
import {FontManagementStore, type IFont} from "./FontManagementStore.ts";
import styles from "./FontManagement.module.less";

const fontExtensions = [".ttf", ".otf", ".woff", ".woff2", ".eot"];
const maxUploadCount = 10;

function LocalizedInput({source, ...props}: {source: string; defaultValue?: string; onChange: (value: string) => void}) {
    const tx = useDataVisoolUITranslate();
    return <Input {...props} placeholder={tx(source)}/>;
}

interface FontUploadItem {
    uid: string;
    name: string;
    file: File;
}

const getFontName = (record: IFont, translate: (source: string) => string) => record.name?.trim() || translate("未命名字体");

const FontManagement = observer(({services}: {services: ResourcePageServices}) => {
    const {globalMessage} = services;
    useWorkbenchLocale(services);
    const tx = services.i18n.translate;
    const [fontManagementStore] = useState(() => new FontManagementStore(services));

    const validateFontFile = (file: File) => {
        const fileExtension = file.name.toLowerCase().split(".").pop();

        if (!fontExtensions.includes(`.${fileExtension}`)) {
            globalMessage.error(<LocalizedText source="请上传字体文件"/>);
            return false;
        }

        return true;
    };

    const {pageData, modalVisible} = fontManagementStore;
    const {records, current, size, total} = pageData;
    const [view, setView] = useWorkbenchListView("datavisool-font-view");

    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [fileList, setFileList] = useState<FontUploadItem[]>([]);
    const [uploadProgress, setUploadProgress] = useState<number>(0);
    const [uploading, setUploading] = useState<boolean>(false);
    const uploadInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        fontManagementStore.init();
        return () => fontManagementStore.destroy();
    }, [fontManagementStore]);

    useEffect(() => {
        setSelectedIds((prev) => {
            const availableIds = new Set(records.map((item) => item.id).filter((id): id is string => Boolean(id)));
            return prev.filter((id) => availableIds.has(id));
        });
    }, [records]);

    const doSearch = (value?: string) => {
        fontManagementStore.searchValue = value?.trim() ?? "";
        fontManagementStore.pageData.current = 1;
        fontManagementStore.getList();
    };

    const toggleSelection = (id?: string) => {
        if (!id) return;

        setSelectedIds((prev) => (
            prev.includes(id)
                ? prev.filter((item) => item !== id)
                : [...prev, id]
        ));
    };

    const closeUploadModal = () => {
        if (uploading) return;
        fontManagementStore.setModalVisible(false);
        setFileList([]);
        setUploadProgress(0);
    };

    const handleUpload = () => {
        if (fileList.length === 0) return;

        setUploading(true);
        setUploadProgress(0);
        const files = fileList.map((file) => file.file);

        fontManagementStore.uploadFont(files, fontManagementStore.currentItem.id, (percent) => {
            setUploadProgress(percent);
        }).then((res) => {
            if (!res) return;
            globalMessage.success(<LocalizedText source="操作成功"/>);
            setFileList([]);
            fontManagementStore.setModalVisible(false);
            fontManagementStore.getList();
        }).finally(() => {
            setUploading(false);
            setUploadProgress(0);
        });
    };

    const editFont = (event: MouseEvent, record: IFont) => {
        event.stopPropagation();
        fontManagementStore.setCurrentItem(record);
        services.globalModal.confirm({
            title: <LocalizedText source="修改字体名称"/>,
            content: (
                <div className={styles.editModalContent}>
                    <LocalizedInput
                        source="请输入字体名称"
                        defaultValue={record.name}
                        onChange={(value) => {
                            fontManagementStore.setCurrentItem({
                                id: record.id,
                                name: value,
                            });
                        }}
                    />
                </div>
            ),
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            onOk: () => fontManagementStore.updateItem(),
            width: 400,
        });
    };

    const deleteFont = (event: MouseEvent, id?: string) => {
        event.stopPropagation();
        if (!id) return;

        services.globalModal.confirm({
            title: <LocalizedText source="删除确认"/>,
            content: <ResourceDeletionImpact assets={services.assets} type="FONT" ids={[id]}/>,
            onOk: () => fontManagementStore.doBatchDelete([id]),
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            width: 400,
        });
    };

    const handleBatchDelete = () => {
        if (selectedIds.length === 0) {
            globalMessage.warning(<LocalizedText source="请选择要删除的字体"/>);
            return;
        }

        services.globalModal.confirm({
            title: <LocalizedText source="删除确认"/>,
            content: <ResourceDeletionImpact assets={services.assets} type="FONT" ids={selectedIds}/>,
            onOk: () => {
                fontManagementStore.doBatchDelete(selectedIds);
                setSelectedIds([]);
            },
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
        });
    };

    const appendFontFiles = (nextFileList: File[]) => {
        if (uploading || nextFileList.length === 0) return;

        setFileList((prev) => {
            const availableCount = maxUploadCount - prev.length;

            if (availableCount <= 0) {
                globalMessage.warning(<LocalizedText source="最多上传 10 个字体文件"/>);
                return prev;
            }

            const validFiles = nextFileList.filter(validateFontFile);
            if (validFiles.length === 0) return prev;

            const acceptedFiles = validFiles.slice(0, availableCount);

            if (validFiles.length > acceptedFiles.length) {
                globalMessage.warning(<LocalizedText source="最多上传 10 个字体文件"/>);
            }

            return [
                ...prev,
                ...acceptedFiles.map((file) => ({
                    uid: `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2)}`,
                    name: file.name,
                    file,
                })),
            ];
        });
    };

    const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
        appendFontFiles(Array.from(event.target.files ?? []));
        event.target.value = "";
    };

    const handleDrop = (event: DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        appendFontFiles(Array.from(event.dataTransfer.files));
    };

    const handleUploadTriggerKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        uploadInputRef.current?.click();
    };

    return (
        <div className={`${workbench.page} ${styles.fontPage}`}>
            <WorkbenchManagementHeader
                title={tx("字体管理")} total={total} view={view} onViewChange={setView} translate={tx}
            >
                <Input
                    className={workbench.searchField}
                    controlClassName={workbench.searchControl}
                    placeholder={tx("搜索字体名称 / 预览内容")}
                    prefix={<IconSearch size={16}/>}
                    onPressEnter={(event) => doSearch(event.currentTarget.value)}
                />
                <Button
                    className={workbench.primaryButton}
                    type="primary"
                    icon={<IconUpload size={18} />}
                    onClick={() => fontManagementStore.setModalVisible(true)}
                >
                    {tx("上传字体")}
                </Button>
                <Button
                    className={workbench.secondaryButton}
                    icon={<IconTrash size={18} />}
                    onClick={handleBatchDelete}
                >
                    {tx("删除")}
                </Button>
            </WorkbenchManagementHeader>

            <main>
                <section>
                    {records.length === 0 ? (
                        <div className={workbench.empty}>
                            <Empty title={null} description={tx("暂无字体")}>
                                <Button className={workbench.primaryButton} type="primary" icon={<IconUpload size={16}/>}
                                        onClick={() => fontManagementStore.setModalVisible(true)}>
                                    {tx("上传字体")}
                                </Button>
                            </Empty>
                        </div>
                    ) : (
                        <div className={workbench.collection} data-view={view}>
                            {records.map((record, index) => {
                                const id = record.id;
                                const fontName = getFontName(record, tx);
                                const isSelected = selectedIds.includes(id || "");

                                return (
                                    <article key={id || `${fontName}-${index}`} className={workbench.record}
                                             data-selectable="true" data-selected={isSelected} onClick={() => toggleSelection(id)}>
                                        <div className={workbench.recordHeader}>
                                            <div className={`${workbench.recordChoice} ${styles.fontChoice}`}
                                                 onClick={(event) => event.stopPropagation()}>
                                                <CheckBox value={isSelected} onChange={() => toggleSelection(id)}>
                                                    {tx("选择字体")}
                                                </CheckBox>
                                            </div>
                                            <div className={workbench.recordTags}>
                                                <span className={workbench.badge} data-tone="positive">{tx("已启用")}</span>
                                            </div>
                                        </div>
                                        <div className={workbench.recordMain}>
                                            <span className={workbench.recordIcon} aria-hidden="true">Aa</span>
                                            <div className={workbench.recordText}>
                                                <h2 title={fontName}>{fontName}</h2>
                                                <p className={styles.previewLine} style={{fontFamily: `"${fontName}"`}}>
                                                    {tx("字体预览")} AaBbCc123
                                                </p>
                                            </div>
                                        </div>
                                        <div className={workbench.recordActions}>
                                            <button type="button" className={workbench.actionPrimary} onClick={(event) => editFont(event, record)}>
                                                <IconPencil size={16}/>
                                                {tx("编辑")}
                                            </button>
                                            <button type="button" className={workbench.actionDanger} onClick={(event) => deleteFont(event, id)}>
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
                            onChange={(page) => fontManagementStore.changeCurrentPage(page)}
                            showSizeChanger={false}
                            showTotal={(totalCount, range) => tx(`第 ${range[0]}-${range[1]} 条，共 ${totalCount} 条`)}
                            controlClassName={workbench.pagination}
                        />
                    </div>
                </section>
            </main>

            <Dialog
                open={modalVisible}
                title={tx("上传字体")}
                onClose={closeUploadModal}
                className={styles.uploadModal}
                bodyClassName={styles.uploadModalBody}
                mask
                maskClosable={false}
                centered
                showClose
                width={520}
            >
                <div
                    className={styles.uploadDragger}
                    role="button"
                    tabIndex={uploading ? -1 : 0}
                    aria-disabled={uploading}
                    onClick={() => {
                        if (!uploading) uploadInputRef.current?.click();
                    }}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={handleDrop}
                    onKeyDown={handleUploadTriggerKeyDown}
                >
                    <input
                        ref={uploadInputRef}
                        type="file"
                        multiple
                        accept={fontExtensions.join(",")}
                        disabled={uploading}
                        className={styles.uploadFileInput}
                        onClick={(event) => event.stopPropagation()}
                        onChange={handleFileInputChange}
                    />
                    <IconUpload color="#717FA6" size={26} />
                    <p className={styles.uploadText}>
                        {fileList.length > 0
                            ? <LocalizedText source="已选择 {count} 个字体文件" values={{count: fileList.length}}/>
                            : tx("点击或拖拽字体文件上传")}
                    </p>
                </div>

                {fileList.length > 0 && (
                    <ul className={styles.uploadFileList}>
                        {fileList.map((file) => (
                            <li key={file.uid}>
                                <span title={file.name}>{file.name}</span>
                                <button
                                    type="button"
                                    disabled={uploading}
                                    onClick={() => setFileList((prev) => prev.filter((item) => item.uid !== file.uid))}
                                >
                                    {tx("删除")}
                                </button>
                            </li>
                        ))}
                    </ul>
                )}

                {uploading && (
                    <div className={styles.uploadProgress}>
                        <div className={styles.uploadProgressTrack}>
                            <div className={styles.uploadProgressBar} style={{width: `${Math.round(uploadProgress)}%`}} />
                        </div>
                        <span>{Math.round(uploadProgress)}%</span>
                    </div>
                )}

                <div className={styles.uploadModalFooter}>
                    <Button
                        key="ok"
                        type="primary"
                        onClick={handleUpload}
                        className={styles.modalUploadButton}
                        loading={uploading}
                        disabled={fileList.length === 0}
                    >
                        {uploading ? tx("上传中...") : tx("上传字体")}
                    </Button>
                    <Button
                        key="cancel"
                        onClick={closeUploadModal}
                        className={styles.modalCancelButton}
                        disabled={uploading}
                    >
                        {tx("取消")}
                    </Button>
                </div>
            </Dialog>
        </div>
    );
});

export default FontManagement;
