/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {ResourceDeletionImpact} from '@/shared/components/ResourceDeletionImpact.tsx';
import {WorkbenchManagementHeader} from "@/shared/workbench/WorkbenchManagementHeader";
import {useWorkbenchListView} from "@/shared/workbench/useWorkbenchListView";
import workbench from "@/shared/workbench/WorkbenchManagement.module.less";
import type {IThreeDModelResource} from "@/api/ModelResourceApi.ts";
import {useWorkbenchLocale, type ResourcePageServices} from "@/shared/workbench/pageServices.ts";
import {LocalizedText} from "@datavisool/ui/basic";
import {useDataVisoolUITranslate} from "@datavisool/ui/basic";
import {useEffect, useRef, useState} from "react";
import type {MouseEvent} from "react";
import {observer} from "mobx-react";
import {Button, Dialog, Dropdown, Empty, Input, Pagination, Progress, Upload as DatavisoolUpload} from "@datavisool/ui";
import type {DropdownMenuItem, UploadFile} from "@datavisool/ui";
import {IconCopy, IconCube, IconTrash, IconPencil, IconEllipsis, IconRefresh, IconSearch, IconUpload} from "@datavisool/icons";
import {ThreeDModelResourceStore} from "./ThreeDModelResourceStore";
import AssetUrlUtil from "@/util/AssetUrlUtil.ts";
import styles from "./ThreeDModelResourceManagement.module.less";
const {Dragger} = DatavisoolUpload;

function LocalizedInput({source, ...props}: {source: string; defaultValue?: string; maxLength?: number; onChange: (value: string) => void}) {
    const tx = useDataVisoolUITranslate();
    return <Input {...props} placeholder={tx(source)}/>;
}

const formatFileSize = (size: number | undefined, translate: (source: string) => string) => {
    if (!size) return translate("未知大小");
    return `${(size / 1024 / 1024).toFixed(2)} MB`;
};

const getModelType = (item: IThreeDModelResource) => {
    if (item.isCompressed === 1) return "ZIP";

    const mimeType = item.type?.trim().toLowerCase();
    if (mimeType?.includes("zip")) return "ZIP";
    if (mimeType?.includes("gltf") || mimeType?.includes("glb")) return "GLTF/GLB";

    const source = (item.name || item.url || "").split("?")[0].toLowerCase();
    if (source.endsWith(".zip")) return "ZIP";
    if (source.endsWith(".fbx")) return "FBX";
    if (source.endsWith(".obj")) return "OBJ";
    if (source.endsWith(".glb") || source.endsWith(".gltf")) return "GLTF/GLB";
    return "GLTF/GLB";
};

const isZipModel = (item: IThreeDModelResource) => getModelType(item) === "ZIP";

const ThreeDModelResourceManagement = observer(({services}: {services: ResourcePageServices}) => {
    const {globalMessage} = services;
    useWorkbenchLocale(services);
    const tx = services.i18n.translate;
    const [threeDModelResourceStore] = useState(() => new ThreeDModelResourceStore(services));

    const getDisplayName = (item: IThreeDModelResource) => item.name?.trim() || tx("未命名模型");

    const {pageData, modalVisible, currentItem} = threeDModelResourceStore;
    const {records, current, size, total} = pageData;
    const [view, setView] = useWorkbenchListView("datavisool-model-view");
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [fileList, setFileList] = useState<UploadFile[]>([]);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploading, setUploading] = useState(false);
    const uploadInFlight = useRef(false);

    useEffect(() => {
        threeDModelResourceStore.init();
        return () => threeDModelResourceStore.destroy();
    }, [threeDModelResourceStore]);

    useEffect(() => {
        setSelectedIds((prev) => {
            const availableIds = new Set(records.map((item) => item.id).filter((id): id is string => Boolean(id)));
            return prev.filter((id) => availableIds.has(id));
        });
    }, [records]);

    const resolveModelUrl = (url?: string) => {
        if (!url) return url;
        return AssetUrlUtil.toLoadableUrl(url);
    };

    const doSearch = (value?: string) => {
        threeDModelResourceStore.searchValue = value?.trim() ?? "";
        threeDModelResourceStore.pageData.current = 1;
        threeDModelResourceStore.getList();
    };

    const toggleSelection = (id?: string) => {
        if (!id) return;
        setSelectedIds((prev) => (
            prev.includes(id)
                ? prev.filter((item) => item !== id)
                : [...prev, id]
        ));
    };

    const handleRename = (item: IThreeDModelResource) => {
        let newName = getDisplayName(item);
        services.globalModal.confirm({
            title: <LocalizedText source="重命名模型"/>,
            content: (
                <LocalizedInput
                    source="请输入新的模型名称"
                    defaultValue={newName}
                    onChange={(value) => newName = value}
                    maxLength={255}
                />
            ),
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            onOk: async () => {
                if (!newName.trim() || !item.id) {
                    globalMessage.error(<LocalizedText source="请输入新的模型名称"/>);
                    return false;
                }
                const result = await services.post<boolean>("/api/model/update", {id: item.id, name: newName.trim()});
                if (result !== true) {
                    if (result === false) globalMessage.error(<LocalizedText source="重命名失败"/>);
                    return false;
                }
                threeDModelResourceStore.getList();
                globalMessage.success(<LocalizedText source="重命名成功"/>);
            }
        });
    };

    const handleCopyUrl = (event: MouseEvent, url?: string) => {
        event.stopPropagation();
        if (!url || !navigator.clipboard) return;
        navigator.clipboard.writeText(resolveModelUrl(url) || url).then(() => {
            globalMessage.success(<LocalizedText source="链接已复制"/>);
        });
    };

    const handleSingleDelete = (event: MouseEvent, id?: string) => {
        event.stopPropagation();
        if (!id) return;
        services.globalModal.confirm({
            title: <LocalizedText source="删除确认"/>,
            content: <ResourceDeletionImpact assets={services.assets} type="MODEL" ids={[id]}/>,
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            onOk: () => threeDModelResourceStore.doBatchDelete([id])
        });
    };

    const handleBatchDelete = () => {
        if (selectedIds.length === 0) {
            globalMessage.warning(<LocalizedText source="请选择要删除的模型"/>);
            return;
        }

        services.globalModal.confirm({
            title: <LocalizedText source="删除确认"/>,
            content: <ResourceDeletionImpact assets={services.assets} type="MODEL" ids={selectedIds}/>,
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            onOk: () => {
                threeDModelResourceStore.doBatchDelete(selectedIds);
                setSelectedIds([]);
            },
        });
    };

    const openUploadModal = () => {
        threeDModelResourceStore.setCurrentItem({});
        threeDModelResourceStore.setModalVisible(true);
    };

    const openReplaceModal = (event: MouseEvent, item: IThreeDModelResource) => {
        event.stopPropagation();
        threeDModelResourceStore.setCurrentItem(item);
        threeDModelResourceStore.setModalVisible(true);
    };

    const uploadAction = (files: File[], id?: string, onProgress?: (percent: number) => void): Promise<boolean> => {
        if (!services.canOperate()) return Promise.resolve(false);
        return new Promise((resolve) => {
            const formData = new FormData();
            files.forEach((file) => {
                formData.append("files", file);
            });
            if (id) formData.append("id", id);

            services.upload<unknown>("/api/model/upload", formData, {onProgress}).then(data => {
                const uploaded = Array.isArray(data) && data.length === files.length;
                if (!uploaded && data !== null) globalMessage.error(<LocalizedText source="上传失败"/>);
                resolve(uploaded);
            }).catch(error => {
                globalMessage.error(<LocalizedText source="上传失败"/>);
                console.error(error);
                resolve(false);
            });
        });
    };

    const handleUpload = () => {
        if (fileList.length === 0 || uploadInFlight.current) return;

        uploadInFlight.current = true;
        setUploading(true);
        setUploadProgress(0);
        const files = fileList.map((file) => file.originFileObj as File).filter(Boolean);
        uploadAction(files, currentItem.id, setUploadProgress).then((res) => {
            if (res) {
                globalMessage.success(<LocalizedText source="操作成功"/>);
                setFileList([]);
                threeDModelResourceStore.setModalVisible(false);
                threeDModelResourceStore.getList();
            }
        }).finally(() => {
            uploadInFlight.current = false;
            setUploading(false);
            setUploadProgress(0);
        });
    };

    const closeUploadModal = () => {
        if (uploading) return;
        threeDModelResourceStore.setModalVisible(false);
        setFileList([]);
        setUploadProgress(0);
    };

    const renderModelCard = (item: IThreeDModelResource, index: number) => {
        const id = item.id;
        const typeLabel = getModelType(item);
        const zipCard = isZipModel(item);
        const isSelected = selectedIds.includes(id || "");
        const menuItems: DropdownMenuItem[] = [
            {
                key: "rename",
                label: tx("重命名"),
                icon: <IconPencil />,
                onClick: ({domEvent}) => {
                    domEvent.stopPropagation();
                    handleRename(item);
                }
            },
            {
                key: "copy",
                label: tx("复制链接"),
                icon: <IconCopy />,
                onClick: ({domEvent}) => handleCopyUrl(domEvent as unknown as MouseEvent, item.url)
            },
            {
                key: "delete",
                label: tx("删除"),
                icon: <IconTrash />,
                danger: true,
                onClick: ({domEvent}) => handleSingleDelete(domEvent as unknown as MouseEvent, id)
            }
        ];

        const name = getDisplayName(item);
        return (
            <article key={id || `${item.url}-${index}`} className={workbench.record}
                     data-selectable="true" data-selected={isSelected} onClick={() => toggleSelection(id)}>
                <div className={workbench.recordHeader}>
                    <button type="button" className={`${workbench.recordChoice} ${workbench.selectionButton}`}
                            aria-label={tx("选择模型")} aria-pressed={isSelected}
                            onClick={event => { event.stopPropagation(); toggleSelection(id); }}/>
                    <div className={workbench.recordTags}>
                        <span className={workbench.badge} data-tone={zipCard ? "warning" : "accent"}>{typeLabel}</span>
                    </div>
                </div>
                <div className={workbench.recordMain}>
                    <span className={workbench.recordIcon} aria-hidden="true"><IconCube size={22}/></span>
                    <div className={workbench.recordText}>
                        <h2 title={name}>{name}</h2>
                        <p>{formatFileSize(item.size, tx)}</p>
                    </div>
                </div>
                <div className={workbench.recordActions}>
                    <button type="button" className={workbench.actionPrimary} onClick={(event) => {
                        event.stopPropagation();
                        handleRename(item);
                    }}>
                        <IconPencil size={16}/>
                        {tx("编辑")}
                    </button>
                    <button type="button" onClick={(event) => openReplaceModal(event, item)}>
                        <IconRefresh size={16}/>
                        {tx("替换")}
                    </button>
                    <Dropdown menu={{items: menuItems}} trigger={["click"]} placement="bottomRight">
                        <button type="button" className={workbench.actionButton} aria-label={tx("更多操作")}
                                title={tx("更多操作")} onClick={event => event.stopPropagation()}>
                            <IconEllipsis size={18}/>
                        </button>
                    </Dropdown>
                    <button type="button" className={workbench.actionDanger} onClick={(event) => handleSingleDelete(event, id)}>
                        <IconTrash size={16}/>
                        {tx("删除")}
                    </button>
                </div>
            </article>
        );
    };

    return (
        <div className={`${workbench.page} ${styles.modelResourcePage}`}>
            <WorkbenchManagementHeader
                title={tx("3D模型资源管理")} total={total} view={view} onViewChange={setView} translate={tx}
            >
                <Input
                    className={workbench.searchField}
                    controlClassName={workbench.searchControl}
                    placeholder={tx("搜索模型名称")}
                    prefix={<IconSearch size={16}/>}
                    onPressEnter={(event) => doSearch(event.currentTarget.value)}
                />
                <Button
                    className={workbench.primaryButton}
                    type="primary"
                    icon={<IconUpload size={18} />}
                    onClick={openUploadModal}
                >
                    {tx("上传模型")}
                </Button>
                <Button
                    className={workbench.secondaryButton}
                    type="default"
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
                            <Empty title={null} description={tx("暂无3D模型资源")}>
                                <Button
                                    className={workbench.primaryButton}
                                    type="primary"
                                    icon={<IconUpload size={16} />}
                                    onClick={openUploadModal}
                                >
                                    {tx("上传模型")}
                                </Button>
                            </Empty>
                        </div>
                    ) : (
                        <div className={workbench.collection} data-view={view}>
                            {records.map((item, index) => renderModelCard(item, index))}
                        </div>
                    )}

                    <div className={workbench.paginationBar}>
                        <Pagination
                            current={current}
                            pageSize={size}
                            total={total}
                            onChange={(page) => threeDModelResourceStore.changeCurrentPage(page)}
                            showSizeChanger={false}
                            showTotal={(totalCount, range) => tx(`第 ${range[0]}-${range[1]} 条，共 ${totalCount} 条`)}
                            controlClassName={workbench.pagination}
                        />
                    </div>
                </section>

            </main>

            <Dialog
                open={modalVisible}
                title={currentItem.id ? tx("替换模型") : tx("上传模型")}
                onClose={closeUploadModal}
                width={520}
                mask
                centered
                showClose
                className={styles.uploadModal}
            >
                <Dragger
                    multiple={!currentItem.id}
                    maxCount={currentItem.id ? 1 : 10}
                    accept=".glb,.gltf,.fbx,.obj,.zip"
                    fileList={fileList}
                    beforeUpload={(file: File) => {
                        const isSupported = /\.(glb|gltf|fbx|obj|zip)$/i.test(file.name);
                        if (!isSupported) {
                            globalMessage.warning(<LocalizedText source="仅支持 .glb、.gltf、.fbx、.obj 或 .zip 文件"/>);
                            return DatavisoolUpload.LIST_IGNORE;
                        }
                        if (file.size === 0) {
                            globalMessage.error(<LocalizedText source="模型文件不能为空"/>);
                            return DatavisoolUpload.LIST_IGNORE;
                        }
                        setFileList((prev) => [
                            ...(currentItem.id ? [] : prev),
                            {
                                uid: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
                                name: file.name,
                                status: "done",
                                originFileObj: file,
                            }
                        ]);
                        return false;
                    }}
                    onRemove={(file) => {
                        setFileList((prev) => prev.filter((item) => item.uid !== file.uid));
                    }}
                    className={styles.uploadDragger}
                    disabled={uploading}
                >
                    <IconUpload color="#7785A7" size={28} />
                    <p className={styles.uploadText}>{tx("支持 .glb、.gltf、.fbx、.obj 或 .zip 多文件模型")}</p>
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
                        {uploading ? tx("上传中...") : currentItem.id ? tx("替换") : tx("上传模型")}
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

export default ThreeDModelResourceManagement;
