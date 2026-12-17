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
import type {MouseEvent} from "react";
import {Button, Dialog, Empty, Input, Pagination, Progress, Upload as DatavisoolUpload} from "@datavisool/ui";
import type {UploadFile} from "@datavisool/ui";
import {observer} from "mobx-react";
import {IconServer, IconTrash, IconPencil, IconSearch, IconSwap, IconUpload as UploadIcon} from "@datavisool/icons";
import {BaseApi} from "@/api/engineering/BaseApi.ts";
import {RemoteComponentStore, type IRemoteComponent} from "./RemoteComponentStore.ts";
import styles from "./RemoteComponentManagement.module.less";

const {Dragger} = DatavisoolUpload;

function LocalizedInput({source, ...props}: {source: string; defaultValue?: string; maxLength?: number; onChange: (value: string) => void}) {
    const tx = useDataVisoolUITranslate();
    return <Input {...props} placeholder={tx(source)}/>;
}

const getComponentName = (record: IRemoteComponent, translate: (source: string) => string) => record.componentName?.trim() || translate("未命名组件");

const RemoteComponentManagement = observer(({services}: {services: ResourcePageServices}) => {
    const {globalMessage} = services;
    useWorkbenchLocale(services);
    const tx = services.i18n.translate;
    const [remoteComponentStore] = useState(() => new RemoteComponentStore(services));

    const validateComponentFile = (file: File) => {
        const lower = file.name.toLowerCase();
        if (!lower.endsWith(".js") && !lower.endsWith(".mjs") && !lower.endsWith(".zip")) {
            globalMessage.error(<LocalizedText source="请上传 js、mjs 或 zip 文件"/>);
            return false;
        }

        if (file.size === 0) {
            globalMessage.error(<LocalizedText source="组件文件不能为空"/>);
            return false;
        }

        return true;
    };

    const {pageData, modalVisible, currentItem} = remoteComponentStore;
    const {records, current, size, total} = pageData;
    const [view, setView] = useWorkbenchListView("datavisool-remote-component-view");
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [fileList, setFileList] = useState<UploadFile[]>([]);
    const [uploadProgress, setUploadProgress] = useState<number>(0);
    const [uploading, setUploading] = useState<boolean>(false);
    const uploadInFlight = useRef(false);

    useEffect(() => {
        remoteComponentStore.init();
        return () => remoteComponentStore.destroy();
    }, [remoteComponentStore]);

    useEffect(() => {
        setSelectedIds((prev) => {
            const availableIds = new Set(records.map((item) => item.id).filter((id): id is string => Boolean(id)));
            return prev.filter((id) => availableIds.has(id));
        });
    }, [records]);

    const doSearch = (value?: string) => {
        remoteComponentStore.searchValue = value?.trim() ?? "";
        remoteComponentStore.pageData.current = 1;
        remoteComponentStore.getList();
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
        remoteComponentStore.setModalVisible(false);
        setFileList([]);
        setUploadProgress(0);
    };

    const openUploadModal = () => {
        remoteComponentStore.setCurrentItem({});
        remoteComponentStore.setModalVisible(true);
    };

    const openReplaceModal = (event: MouseEvent, record: IRemoteComponent) => {
        event.stopPropagation();
        remoteComponentStore.setCurrentItem({id: record.id});
        remoteComponentStore.setModalVisible(true);
    };

    const editComponent = (event: MouseEvent, record: IRemoteComponent) => {
        event.stopPropagation();
        let name = record.componentName || "";
        services.globalModal.confirm({
            title: <LocalizedText source="修改组件名称"/>,
            content: (
                <div className={styles.editModalContent}>
                    <LocalizedInput
                        source="请输入组件名称"
                        defaultValue={record.componentName}
                        maxLength={255}
                        onChange={(value) => {name = value;}}
                    />
                </div>
            ),
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            onOk: async () => {
                if (!record.id || !name.trim()) {
                    globalMessage.error(<LocalizedText source="请输入组件名称"/>);
                    return false;
                }
                const result = await services.post<boolean>("/api/remote/component/update", {id: record.id, componentName: name.trim()});
                if (result !== true) {
                    if (result === false) globalMessage.error(<LocalizedText source="修改失败"/>);
                    return false;
                }
                remoteComponentStore.getList();
                globalMessage.success(<LocalizedText source="操作成功"/>);
            },
            width: 400,
        });
    };

    const deleteItems = async (ids: string[]) => {
        const result = await services.post<boolean>("/api/remote/component/batchDel", ids);
        if (result !== true) {
            if (result === false) globalMessage.error(<LocalizedText source="删除失败"/>);
            return false;
        }
        setSelectedIds([]);
        remoteComponentStore.getList();
        globalMessage.success(<LocalizedText source="删除成功"/>);
    };

    const deleteComponent = (event: MouseEvent, id?: string) => {
        event.stopPropagation();
        if (!id) return;

        services.globalModal.confirm({
            title: <LocalizedText source="删除确认"/>,
            content: <ResourceDeletionImpact assets={services.assets} type="COMPONENT" ids={[id]}/>,
            onOk: () => deleteItems([id]),
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            width: 460,
        });
    };

    const handleBatchDelete = () => {
        if (selectedIds.length === 0) {
            globalMessage.warning(<LocalizedText source="请选择要删除的服务器组件"/>);
            return;
        }

        services.globalModal.confirm({
            title: <LocalizedText source="删除确认"/>,
            content: <ResourceDeletionImpact assets={services.assets} type="COMPONENT" ids={selectedIds}/>,
            onOk: () => deleteItems(selectedIds),
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            width: 460,
        });
    };

    const handleUpload = () => {
        if (fileList.length === 0 || uploadInFlight.current || !services.canOperate()) return;

        uploadInFlight.current = true;
        setUploading(true);
        setUploadProgress(24);
        const file = fileList[0].originFileObj as File;

        services.trackWrite(new BaseApi(services).uploadRemoteComponent(file, currentItem.id)).then((res) => {
            if (res !== true) {
                if (res === false) globalMessage.error(<LocalizedText source="上传失败"/>);
                return;
            }
            setUploadProgress(100);
            globalMessage.success(<LocalizedText source="操作成功"/>);
            setFileList([]);
            remoteComponentStore.setModalVisible(false);
            remoteComponentStore.getList();
        }).finally(() => {
            uploadInFlight.current = false;
            setUploading(false);
            setUploadProgress(0);
        });
    };

    const uploadModeText = currentItem.id ? tx("替换") : tx("上传");

    return (
        <div className={`${workbench.page} ${styles.remoteComponentPage}`}>
            <WorkbenchManagementHeader
                title={tx("服务器组件")} total={total} view={view} onViewChange={setView} translate={tx}
            >
                <Input
                    className={workbench.searchField}
                    controlClassName={workbench.searchControl}
                    placeholder={tx("搜索服务器组件")}
                    prefix={<IconSearch size={16}/>}
                    onPressEnter={(event) => doSearch(event.currentTarget.value)}
                />
                <Button
                    className={workbench.primaryButton}
                    type="primary"
                    icon={<UploadIcon size={19} />}
                    onClick={openUploadModal}
                >
                    {tx("上传")}
                </Button>
                <Button
                    className={workbench.secondaryButton}
                    type="default"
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
                            <Empty title={null} description={tx("暂无服务器组件")}>
                                <Button
                                    className={workbench.primaryButton}
                                    type="primary"
                                    icon={<UploadIcon size={16} />}
                                    onClick={openUploadModal}
                                >
                                    {tx("上传")}
                                </Button>
                            </Empty>
                        </div>
                    ) : (
                        <div className={workbench.collection} data-view={view}>
                            {records.map((record, index) => {
                                const id = record.id;
                                const componentName = getComponentName(record, tx);
                                const isSelected = selectedIds.includes(id || "");
                                return (
                                    <article key={id || `${componentName}-${index}`} className={workbench.record}
                                             data-selectable="true" data-selected={isSelected} onClick={() => toggleSelection(id)}>
                                        <div className={workbench.recordHeader}>
                                            <button type="button"
                                                    className={`${workbench.recordChoice} ${workbench.selectionButton}`}
                                                    aria-label={isSelected ? tx("取消选择组件") : tx("选择组件")}
                                                    aria-pressed={isSelected}
                                                    onClick={(event) => { event.stopPropagation(); toggleSelection(id); }}/>
                                            <div className={workbench.recordTags}>
                                                <span className={workbench.badge} data-tone="accent">{tx("远程组件")}</span>
                                            </div>
                                        </div>
                                        <div className={workbench.recordMain}>
                                            <span className={workbench.recordIcon} aria-hidden="true"><IconServer size={22}/></span>
                                            <div className={workbench.recordText}>
                                                <h2 title={componentName}>{componentName}</h2>
                                                <p title={record.url || ""}>{record.url || tx("未配置组件地址")}</p>
                                            </div>
                                        </div>
                                        <div className={workbench.recordActions}>
                                            <button type="button" className={workbench.actionPrimary} onClick={(event) => editComponent(event, record)}>
                                                <IconPencil size={16}/>
                                                {tx("编辑")}
                                            </button>
                                            <button type="button" onClick={(event) => openReplaceModal(event, record)}>
                                                <IconSwap size={16}/>
                                                {tx("替换")}
                                            </button>
                                            <button type="button" className={workbench.actionDanger} onClick={(event) => deleteComponent(event, id)}>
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
                            onChange={(page) => remoteComponentStore.changeCurrentPage(page)}
                            showSizeChanger={false}
                            showTotal={(totalCount, range) => tx(`第 ${range[0]}-${range[1]} 条，共 ${totalCount} 条`)}
                            controlClassName={workbench.pagination}
                        />
                    </div>
                </section>
            </main>

            <Dialog
                open={modalVisible}
                title={currentItem.id ? tx("替换服务器组件") : tx("上传服务器组件")}
                onClose={closeUploadModal}
                width={520}
                mask
                centered
                showClose
                className={styles.uploadModal}
            >
                <Dragger
                    multiple={false}
                    maxCount={1}
                    fileList={fileList}
                    accept=".js,.mjs,.zip"
                    beforeUpload={(file: File) => {
                        if (!validateComponentFile(file)) {
                            return DatavisoolUpload.LIST_IGNORE;
                        }

                        setFileList([{
                            uid: `${file.name}-${Date.now()}`,
                            name: file.name,
                            status: "done",
                            originFileObj: file,
                        }]);
                        return false;
                    }}
                    onRemove={() => {
                        setFileList([]);
                    }}
                    className={styles.uploadDragger}
                    disabled={uploading}
                >
                    <UploadIcon color="#717171" size={22} />
                    <p className={styles.uploadText}>{tx("点击或拖拽 js / mjs / zip 文件上传")}</p>
                </Dragger>
                {uploading && (
                    <div className={styles.progressWrap}>
                        <Progress percent={Math.round(uploadProgress)} status="active" />
                    </div>
                )}
                <div className={styles.uploadModalFooter}>
                    <Button
                        type="primary"
                        onClick={handleUpload}
                        className={styles.modalUploadButton}
                        loading={uploading}
                        disabled={fileList.length === 0}
                    >
                        {uploading ? (currentItem.id ? tx("替换中...") : tx("上传中...")) : uploadModeText}
                    </Button>
                    <Button
                        onClick={closeUploadModal}
                        className={styles.modalCancelButton}
                        type="default"
                        disabled={uploading}
                    >
                        {tx("取消")}
                    </Button>
                </div>
            </Dialog>
        </div>
    );
});

export default RemoteComponentManagement;
