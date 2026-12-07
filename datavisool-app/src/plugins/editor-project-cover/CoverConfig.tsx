/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {LocalizedText} from '@datavisool/ui/basic';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import './CoverConfig.less';
import {useEffect, useRef, useState} from "react";
import {Button, Dialog, Upload as DatavisoolUpload, type UploadFile} from "@datavisool/ui";
import {IconRemove, IconUploadComputer} from "@datavisool/icons";

const {Dragger} = DatavisoolUpload;

type CoverUploadFile = UploadFile & {
    url?: string;
};

interface CoverConfigProps {
    onClose: () => void;
    canEdit(): boolean;
    globalMessage: GlobalMessageService;
    uploadCover(file: File): Promise<string | null>;
    trackUpload(task: Promise<void>): void;
}

export const CoverConfig = ({onClose, canEdit, globalMessage, uploadCover, trackUpload}: CoverConfigProps) => {
    const uiTranslate = useDataVisoolUITranslate();
    const urlRef = useRef<string | null>(null);
    const imageFileRef = useRef<File | null>(null);
    const mounted = useRef(false);
    const uploadPending = useRef(false);
    const [fileList, setFileList] = useState<CoverUploadFile[]>([]);
    const [saving, setSaving] = useState(false);
    const currentFile = fileList[0];

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            if (urlRef.current) URL.revokeObjectURL(urlRef.current);
            urlRef.current = null;
            imageFileRef.current = null;
        };
    }, []);

    const doSave = () => {
        if (!canEdit() || uploadPending.current) return;
        if (!imageFileRef.current) {
            globalMessage.warning(<LocalizedText source={"请先上传封面"}/>);
            return;
        }
        const file = imageFileRef.current;
        uploadPending.current = true;
        setSaving(true);
        trackUpload((async () => {
            try {
                const data = await uploadCover(file);
                if (!mounted.current) return;
                if (data) {
                    globalMessage.info(<LocalizedText source={"封面生成成功！"}/>);
                    _onClose(true);
                } else globalMessage.error(<LocalizedText source={"封面生成失败！"}/>);
            } catch {
                if (mounted.current) globalMessage.error(<LocalizedText source={"封面生成失败！"}/>);
            } finally {
                uploadPending.current = false;
                if (mounted.current) setSaving(false);
            }
        })());
    }

    const _onClose = (completed = false) => {
        if (!completed && (!canEdit() || uploadPending.current)) return;
        if (urlRef.current) {
            URL.revokeObjectURL(urlRef.current!);
            urlRef.current = null;
        }
        imageFileRef.current = null;
        onClose();
    }

    const clearSelectedFile = () => {
        if (!canEdit() || uploadPending.current) return;
        if (urlRef.current) {
            URL.revokeObjectURL(urlRef.current);
            urlRef.current = null;
        }
        imageFileRef.current = null;
        setFileList([]);
    }

    const beforeUpload = (file: File, selectedFiles: File[]) => {
        if (!canEdit() || uploadPending.current) return DatavisoolUpload.LIST_IGNORE;
        if (file !== selectedFiles[0]) return DatavisoolUpload.LIST_IGNORE;
        clearSelectedFile();
        imageFileRef.current = file;
        const url = URL.createObjectURL(file);
        urlRef.current = url;
        setFileList([{
            uid: `${file.name}-${file.lastModified}-${file.size}`,
            name: file.name,
            status: 'done',
            size: file.size,
            type: file.type,
            originFileObj: file,
            url
        }]);
        //阻止默认上传
        return false;
    }

    return (
        <Dialog
            title={<div className={'cover-config-title'}>
                <span className={'cover-config-title-main'}>{uiTranslate("封面设置")}</span>
                <span className={'cover-config-title-sub'}>{uiTranslate("用于项目列表展示，建议使用横版图片")}</span>
            </div>}
            className={'cover-config-modal'}
            open={true}
            width={620}
            onClose={_onClose}
            mask
            maskClosable={!saving}
            centered
            showClose={!saving}
        >
            <div className={'cover-config-content'}>
                <div className={'cover-upload-section'}>
                    <Dragger
                        beforeUpload={beforeUpload}
                        fileList={fileList}
                        accept={'image/*'}
                        disabled={saving}
                        className={`cover-upload${currentFile?.url ? ' has-file' : ''}`}
                    >
                        <div className={`cover-drop-zone${currentFile?.url ? ' has-file' : ''}`}>
                            {currentFile?.url ? <>
                                <img className={'cover-preview-image'} src={currentFile.url} alt={uiTranslate("封面预览")}/>
                                <span className={'cover-preview-badge'}>
                                    <IconUploadComputer size={16} strokeWidth={0.875} aria-hidden="true"/>
                                    {uiTranslate("点击更换")}
                                </span>
                            </> : <div className={'cover-empty-layout'}>
                                <span className={'cover-upload-icon'} aria-hidden="true">
                                    <IconUploadComputer size={24} strokeWidth={0.875}/>
                                </span>
                                <span className={'cover-upload-title'}>{uiTranslate("拖拽图片到此处")}</span>
                                <span className={'cover-upload-btn'}>{uiTranslate("选择图片")}</span>
                                <span className="upload-meta">{uiTranslate("支持 JPG / PNG / WebP")}</span>
                            </div>}
                        </div>
                    </Dragger>
                    <div className={'cover-file-bar'} aria-live="polite">
                        <div className={'cover-file-info'}>
                            <span className={'cover-file-name'} title={currentFile?.name || undefined}>
                                {currentFile?.name || uiTranslate("未选择图片")}
                            </span>
                            <span className={'cover-file-meta'}>
                                {currentFile ? uiTranslate("待保存为项目封面") : uiTranslate("建议使用 16:9 图片")}
                            </span>
                        </div>
                        {currentFile && <div className={'cover-file-actions'}>
                            <Button
                                type={'text'}
                                className={'cover-text-btn danger'}
                                icon={<IconRemove size={16} strokeWidth={0.875} aria-hidden="true"/>}
                                onClick={clearSelectedFile}
                                disabled={saving}
                            >
                                {uiTranslate("移除")}
                            </Button>
                        </div>}
                    </div>
                </div>
                <div className={'cover-action-section'}>
                    <Button type="default" onClick={() => _onClose()} className="cover-cancel-btn" disabled={saving}>{uiTranslate("取消")}</Button>
                    <Button
                        type="primary"
                        onClick={doSave}
                        className="cover-save-btn"
                        loading={saving}
                        disabled={!currentFile}
                    >
                        {uiTranslate("保存封面")}
                    </Button>
                </div>
            </div>
        </Dialog>
    );
}
