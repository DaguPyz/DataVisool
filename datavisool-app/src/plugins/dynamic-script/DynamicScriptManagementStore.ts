/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type {WorkbenchPageServices} from "@/shared/workbench/pageServices.ts";
import {action, makeObservable, observable, override, runInAction} from "mobx";
import {createElement} from "react";
import {LocalizedText} from "@datavisool/ui/basic";
import {BaseResourceStore} from "@/shared/resources/BaseResourceStore.ts";

const liveText = (source: string) => createElement(LocalizedText, {source});

export interface IDynamicScript {
    id?: string;
    key?: string;
    name?: string;
    type?: string;
    url?: string;
    projectId?: string;
    scriptFile?: File;
}

export class DynamicScriptManagementStore extends BaseResourceStore<IDynamicScript> {
    constructor(services: WorkbenchPageServices) {
        super(services);
        makeObservable(this, {
            fileList: observable,
            saving: observable,
            setFileList: action.bound,
            saveOrUpdateDynamicScript: action.bound,
            setModalVisible: override,
            init: override,
            getList: override
        });
        // Set default currentItem state
        this.currentItem = { type: 'REMOTE' };
    }

    getListApiUrl = '/api/dynamicScript/pageList';
    deleteApiUrl = '/api/dynamicScript/batchDel';
    updateApiUrl = '/api/dynamicScript/update';
    protected retainSearchValue = true;
    protected correctOutOfRangePage = true;

    projectId: string | undefined = undefined;
    saving = false;

    // 文件列表
    fileList: { name: string, uid: string }[] = [];

    setFileList(fileList: { name: string, uid: string }[]) {
        this.fileList = fileList;
    }

    setModalVisible(visible: boolean) {
        this.modalVisible = visible;
        if (!visible) {
            this.currentItem = { type: 'REMOTE', projectId: this.projectId };
            this.fileList = [];
        }
    }

    init(projectId?: string) {
        this.projectId = projectId;
        this.currentItem = {type: 'REMOTE', projectId};
        this.fileList = [];
        this.saving = false;
        super.init();
    }

    getList(extraParams: Record<string, unknown> = {}) {
        super.getList({...extraParams, projectId: this.projectId});
    }

    renameScript(id: string, name: string) {
        return this.applyChange(this.updateApiUrl, {id, name, projectId: this.projectId}, '保存失败', '操作成功');
    }

    deleteScripts(ids: string[]) {
        return this.applyChange(this.deleteApiUrl, ids, '删除失败', '删除成功');
    }

    private async applyChange(url: string, data: unknown, failure: string, success: string) {
        const context = this.captureRequestContext();
        const result = await this.services.post<boolean>(url, data);
        if (!this.isRequestContextCurrent(context)) return false;
        if (result !== true) {
            if (result !== null) this.services.globalMessage.error(liveText(failure));
            return false;
        }
        this.services.globalMessage.success(liveText(success));
        this.getList();
        return true;
    }

    saveOrUpdateDynamicScript = async () => {
        if (this.saving) return false;
        const {name, type, url, id, scriptFile} = this.currentItem;
        const projectId = this.currentItem.projectId ?? this.projectId;
        if (type === 'LOCAL' && !scriptFile) {
            this.services.globalMessage.error(liveText('请选择脚本文件'));
            return;
        }
        if (type === 'REMOTE' && !url) {
            this.services.globalMessage.error(liveText('请输入远程脚本地址'));
            return;
        }

        if (type === 'REMOTE') {
            try {
                const address = url!.trim();
                if (!/^(https?:)?\/\//i.test(address) || /\s/u.test(address)) throw new Error('invalid url');
                const parsed = new URL(address.startsWith('//') ? `https:${address}` : address);
                if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname) throw new Error('invalid url');
            } catch {
                this.services.globalMessage.error(liveText('请输入有效的 HTTP 或 HTTPS 脚本地址'));
                return false;
            }
        }

        const context = this.captureRequestContext();
        this.saving = true;
        try {
            const formData = new FormData();
            if (scriptFile) formData.append('scriptFile', scriptFile);
            formData.append('name', name ?? '');
            formData.append('type', type!);
            if (url) formData.append('url', url.trim());
            if (projectId) formData.append('projectId', projectId);
            if (id) formData.append('id', id);
            const res = await this.services.post('/api/dynamicScript/saveOrUpdate', formData, {
                headers: {'Content-Type': 'multipart/form-data'}
            });

            if (!this.isRequestContextCurrent(context)) return false;
            if (res === true) {
                this.services.globalMessage.success(liveText('操作成功'));
                this.setModalVisible(false);
                this.getList();
                return true;
            }
            if (res === false) this.services.globalMessage.error(liveText('操作失败'));
            return false;
        } finally {
            if (this.isRequestContextCurrent(context)) runInAction(() => { this.saving = false; });
        }
    }
}

