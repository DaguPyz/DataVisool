/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {ResourceDeletionImpact} from '@/shared/components/ResourceDeletionImpact.tsx';
import {WorkbenchManagementHeader} from "@/shared/workbench/WorkbenchManagementHeader";
import {useWorkbenchListView} from "@/shared/workbench/useWorkbenchListView";
import workbench from "@/shared/workbench/WorkbenchManagement.module.less";
import {useWorkbenchLocale, type ResourcePageServices} from "@/shared/workbench/pageServices.ts";
import {LocalizedText} from "@datavisool/ui/basic";
import {useDataVisoolUITranslate} from "@datavisool/ui/basic";
import {useCallback, useEffect, useRef, useState} from "react";
import type {MouseEvent} from "react";
import {observer} from "mobx-react";
import {Button, Dialog, Dropdown, Empty, Input, Pagination, Progress, Upload as DatavisoolUpload} from "@datavisool/ui";
import type {DropdownMenuItem, UploadFile} from "@datavisool/ui";
import {IconCopy, IconTrash, IconPencil, IconEllipsis, IconPlay, IconSearch, IconUpload, IconFilm} from "@datavisool/icons";
import {VideoResourceStore, type IVideoResource} from "./VideoResourceStore";
import AssetUrlUtil from "@/util/AssetUrlUtil.ts";
import styles from "./VideoResourceManagement.module.less";

const {Dragger} = DatavisoolUpload;

function LocalizedInput({source, ...props}: {source: string; defaultValue?: string; maxLength?: number; onChange: (value: string) => void}) {
    const tx = useDataVisoolUITranslate();
    return <Input {...props} placeholder={tx(source)}/>;
}
const videoExtensions = new Set(["mp4", "avi", "mov", "wmv", "flv", "mkv", "webm"]);
const videoApplicationTypes = new Set(["application/octet-stream", "application/mp4", "application/x-matroska", "application/x-msvideo", "application/x-troff-msvideo", "application/vnd.ms-asf", "application/x-shockwave-flash"]);

const formatFileSize = (size: number | undefined, translate: (source: string) => string) => {
    if (!size) return translate("未知大小");
    return `${(size / 1024 / 1024).toFixed(2)} MB`;
};

const getVideoType = (item: IVideoResource) => {
    const mimeType = item.type?.trim().toLowerCase();
    if (mimeType === "video/quicktime") return "MOV";
    if (mimeType?.includes("/")) return mimeType.split("/").pop()?.slice(0, 4).toUpperCase() || "VIDEO";

    const source = item.name || item.url || "";
    const extension = source.split("?")[0].split(".").pop();
    if (!extension || extension === source) return "MOV";
    return extension.slice(0, 4).toUpperCase();
};

const VideoResourceManagement = observer(({services}: {services: ResourcePageServices}) => {
    const {globalMessage} = services;
    useWorkbenchLocale(services);
    const tx = services.i18n.translate;
    const [videoResourceStore] = useState(() => new VideoResourceStore(services));

    const unnamedVideo = tx("未命名视频");
    const previewVideoLabel = tx("预览视频");
    const getDisplayName = useCallback((item: IVideoResource) => item.name?.trim() || unnamedVideo, [unnamedVideo]);

    const {pageData, modalVisible} = videoResourceStore;
    const {records, current, size, total} = pageData;
    const [view, setView] = useWorkbenchListView("datavisool-video-view");
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [fileList, setFileList] = useState<UploadFile[]>([]);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploading, setUploading] = useState(false);
    const uploadInFlight = useRef(false);
    const [previewItem, setPreviewItem] = useState<IVideoResource | null>(null);
    const [previewError, setPreviewError] = useState(false);
    const previewReturnFocus = useRef<HTMLElement | null>(null);
    const preparePreview = useCallback((node: HTMLDivElement | null) => {
        if (!node || !previewItem) return;
        const dialog = node.closest<HTMLElement>('[role="dialog"]');
        dialog?.setAttribute("aria-label", `${previewVideoLabel} ${getDisplayName(previewItem)}`);
        dialog?.querySelector<HTMLButtonElement>(".datavisool-dialog-close")?.focus();
    }, [previewItem, previewVideoLabel, getDisplayName]);

    useEffect(() => {
        if (!previewItem) return;
        const closeOnEscape = (event: globalThis.KeyboardEvent) => {
            if (event.key === "Escape") setPreviewItem(null);
            if (event.key !== "Tab") return;
            const dialog = document.querySelector<HTMLElement>(`.${styles.previewModal}`);
            const focusable = dialog?.querySelectorAll<HTMLElement>('button:not(:disabled), video[controls]');
            if (!focusable?.length) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        };
        document.addEventListener("keydown", closeOnEscape);
        return () => {
            document.removeEventListener("keydown", closeOnEscape);
            if (previewReturnFocus.current?.isConnected) previewReturnFocus.current.focus();
        };
    }, [previewItem]);

    useEffect(() => {
        videoResourceStore.init();
        return () => videoResourceStore.destroy();
    }, [videoResourceStore]);

    useEffect(() => {
        setSelectedIds((prev) => {
            const availableIds = new Set(records.map((item) => item.id).filter((id): id is string => Boolean(id)));
            return prev.filter((id) => availableIds.has(id));
        });
    }, [records]);

    const resolveVideoUrl = (url?: string) => {
        if (!url) return url;
        return AssetUrlUtil.toLoadableUrl(url);
    };

    const doSearch = (value?: string) => {
        videoResourceStore.searchValue = value?.trim() ?? "";
        videoResourceStore.pageData.current = 1;
        videoResourceStore.getList();
    };

    const toggleSelection = (id?: string) => {
        if (!id) return;
        setSelectedIds((prev) => (
            prev.includes(id)
                ? prev.filter((item) => item !== id)
                : [...prev, id]
        ));
    };

    const openPreview = (item: IVideoResource) => {
        if (!item.url) {
            globalMessage.error(<LocalizedText source="视频地址不可用"/>);
            return;
        }
        previewReturnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setPreviewError(false);
        setPreviewItem(item);
    };

    const handleRename = (item: IVideoResource) => {
        let newName = getDisplayName(item);
        services.globalModal.confirm({
            title: <LocalizedText source="重命名视频"/>,
            content: (
                <LocalizedInput
                    source="请输入新的视频名称"
                    defaultValue={newName}
                    onChange={(value) => newName = value}
                    maxLength={255}
                />
            ),
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            onOk: async () => {
                if (!newName.trim() || !item.id) {
                    globalMessage.error(<LocalizedText source="请输入新的视频名称"/>);
                    return false;
                }
                const result = await services.post<boolean>("/api/video/update", {id: item.id, name: newName.trim()});
                if (result !== true) {
                    if (result === false) globalMessage.error(<LocalizedText source="重命名失败"/>);
                    return false;
                }
                videoResourceStore.getList();
                globalMessage.success(<LocalizedText source="重命名成功"/>);
            }
        });
    };

    const handleCopyUrl = (event: MouseEvent, url?: string) => {
        event.stopPropagation();
        if (!url || !navigator.clipboard) return;
        navigator.clipboard.writeText(resolveVideoUrl(url) || url).then(() => {
            globalMessage.success(<LocalizedText source="链接已复制"/>);
        });
    };

    const handleSingleDelete = (event: MouseEvent, id?: string) => {
        event.stopPropagation();
        if (!id) return;
        services.globalModal.confirm({
            title: <LocalizedText source="删除确认"/>,
            content: <ResourceDeletionImpact assets={services.assets} type="VIDEO" ids={[id]}/>,
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            onOk: () => videoResourceStore.doBatchDelete([id])
        });
    };

    const handleBatchDelete = () => {
        if (selectedIds.length === 0) {
            globalMessage.warning(<LocalizedText source="请选择要删除的视频"/>);
            return;
        }

        services.globalModal.confirm({
            title: <LocalizedText source="删除确认"/>,
            content: <ResourceDeletionImpact assets={services.assets} type="VIDEO" ids={selectedIds}/>,
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            onOk: () => {
                videoResourceStore.doBatchDelete(selectedIds);
                setSelectedIds([]);
            },
        });
    };

    const uploadAction = (files: File[], onProgress?: (percent: number) => void): Promise<boolean> => {
        if (!services.canOperate()) return Promise.resolve(false);
        return new Promise((resolve) => {
            const formData = new FormData();
            files.forEach((file) => {
                formData.append("files", file);
            });

            services.upload<unknown>("/api/video/upload", formData, {onProgress}).then(data => {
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
        uploadAction(files, setUploadProgress).then((res) => {
            if (res) {
                globalMessage.success(<LocalizedText source="上传成功"/>);
                setFileList([]);
                videoResourceStore.setModalVisible(false);
                videoResourceStore.getList();
            }
        }).finally(() => {
            uploadInFlight.current = false;
            setUploading(false);
            setUploadProgress(0);
        });
    };

    const closeUploadModal = () => {
        if (uploading) return;
        videoResourceStore.setModalVisible(false);
        setFileList([]);
        setUploadProgress(0);
    };

    const renderVideoCard = (item: IVideoResource, index: number) => {
        const id = item.id;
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
        const previewLabel = `${previewVideoLabel} ${name}`;
        return (
            <article key={id || `${item.url}-${index}`} className={workbench.record}
                     data-selectable="true" data-selected={isSelected} onClick={() => openPreview(item)}>
                <div className={workbench.recordHeader}>
                    <button type="button" role="checkbox" aria-checked={isSelected}
                            aria-label={`${tx("选择视频")} ${name}`}
                            className={`${workbench.recordChoice} ${workbench.selectionButton}`}
                            onClick={event => { event.stopPropagation(); toggleSelection(id); }}/>
                    <div className={workbench.recordTags}>
                        <span className={workbench.badge} data-tone="accent">{getVideoType(item)}</span>
                    </div>
                </div>
                <div className={workbench.recordMain}>
                    <span className={workbench.recordIcon} aria-hidden="true"><IconFilm size={22}/></span>
                    <div className={workbench.recordText}>
                        <h2 title={name}>{name}</h2>
                        <p>{formatFileSize(item.size, tx)}</p>
                    </div>
                </div>
                <div className={workbench.recordActions}>
                    <button type="button" className={workbench.actionPrimary} aria-label={previewLabel}
                            onClick={event => { event.stopPropagation(); openPreview(item); }}>
                        <IconPlay size={16}/>
                        {tx("预览")}
                    </button>
                    <Dropdown menu={{items: menuItems}} trigger={["click"]} placement="bottomRight">
                        <button type="button" className={workbench.actionButton} aria-label={tx("更多操作")}
                                title={tx("更多操作")} onClick={event => event.stopPropagation()}>
                            <IconEllipsis size={18}/>
                        </button>
                    </Dropdown>
                </div>
            </article>
        );
    };

    return (
        <div className={`${workbench.page} ${styles.videoResourcePage}`}>
            <WorkbenchManagementHeader
                title={tx("视频资源管理")} total={total} view={view} onViewChange={setView} translate={tx}
            >
                <Input
                    className={workbench.searchField}
                    controlClassName={workbench.searchControl}
                    placeholder={tx("搜索视频名称")}
                    prefix={<IconSearch size={16}/>}
                    onPressEnter={(event) => doSearch(event.currentTarget.value)}
                />
                <Button
                    className={workbench.primaryButton}
                    type="primary"
                    icon={<IconUpload size={18} />}
                    onClick={() => videoResourceStore.setModalVisible(true)}
                >
                    {tx("上传")}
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
                            <Empty title={null} description={tx("暂无视频资源")}>
                                <Button
                                    className={workbench.primaryButton}
                                    type="primary"
                                    icon={<IconUpload size={16} />}
                                    onClick={() => videoResourceStore.setModalVisible(true)}
                                >
                                    {tx("上传")}
                                </Button>
                            </Empty>
                        </div>
                    ) : (
                        <div className={workbench.collection} data-view={view}>
                            {records.map((item, index) => renderVideoCard(item, index))}
                        </div>
                    )}

                    <div className={workbench.paginationBar}>
                        <Pagination
                            current={current}
                            pageSize={size}
                            total={total}
                            onChange={(page) => videoResourceStore.changeCurrentPage(page)}
                            showSizeChanger={false}
                            showTotal={(totalCount, range) => tx(`第 ${range[0]}-${range[1]} 条，共 ${totalCount} 条`)}
                            controlClassName={workbench.pagination}
                        />
                    </div>
                </section>

            </main>

            <Dialog
                open={modalVisible}
                title={tx("上传视频")}
                onClose={closeUploadModal}
                width={520}
                mask
                centered
                showClose
                className={styles.uploadModal}
            >
                <Dragger
                    multiple
                    maxCount={10}
                    accept="video/*"
                    fileList={fileList}
                    beforeUpload={(file: File) => {
                        const extension = file.name.split(".").pop()?.toLowerCase() || "";
                        if (!videoExtensions.has(extension) || (file.type && !file.type.startsWith("video/") && !videoApplicationTypes.has(file.type))) {
                            globalMessage.error(<LocalizedText source="请选择支持的视频文件"/>);
                            return DatavisoolUpload.LIST_IGNORE;
                        }
                        if (file.size === 0) {
                            globalMessage.error(<LocalizedText source="视频文件不能为空"/>);
                            return DatavisoolUpload.LIST_IGNORE;
                        }
                        setFileList((prev) => [...prev, {
                            uid: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
                            name: file.name,
                            status: "done",
                            originFileObj: file,
                        }]);
                        return false;
                    }}
                    onRemove={(file) => {
                        setFileList((prev) => prev.filter((item) => item.uid !== file.uid));
                    }}
                    className={styles.uploadDragger}
                    disabled={uploading}
                >
                    <IconUpload color="#7785A7" size={28} />
                    <p className={styles.uploadText}>{tx("点击或拖拽视频文件上传")}</p>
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
                        {uploading ? tx("上传中...") : tx("上传")}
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

            <Dialog
                open={!!previewItem}
                title={previewItem ? getDisplayName(previewItem) : ""}
                onClose={() => setPreviewItem(null)}
                width={800}
                mask
                centered
                showClose
                className={styles.previewModal}
            >
                {previewItem && (
                    <div ref={preparePreview}>
                        <video
                            className={styles.previewVideo}
                            src={resolveVideoUrl(previewItem.url)}
                            aria-label={getDisplayName(previewItem)}
                            controls
                            autoPlay
                            playsInline
                            preload="metadata"
                            onError={() => setPreviewError(true)}
                        >
                            {tx("您的浏览器不支持 video 标签。")}
                        </video>
                        {previewError && <p className={styles.previewError} role="alert">{tx("无法播放此视频，请检查文件格式或链接")}</p>}
                    </div>
                )}
            </Dialog>
        </div>
    );
});

export default VideoResourceManagement;
