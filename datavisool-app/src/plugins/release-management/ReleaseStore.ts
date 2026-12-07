/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type {WorkbenchPageServices} from "@/shared/workbench/pageServices.ts";
import {action, makeObservable, observable, override, runInAction} from "mobx";
import {createElement} from "react";
import {LocalizedText} from "@datavisool/ui/basic";
import type {IPage} from "@datavisool/sdk/types";
import {HybridCryptoUtil} from "@/util/HybridCryptoUtil.ts";
import {BaseResourceStore, IBaseResource} from "@/shared/resources/BaseResourceStore.ts";

const liveText = (source: string) => createElement(LocalizedText, {source});

export interface IReleaseProjectItem extends IBaseResource {
    id?: string;
    key?: string;
    name?: string;
    state?: boolean;
    updateTime?: string;
    description?: string;
    des?: string;
    expirationDate?: number;
    encrypt?: boolean;
    password?: string;
}

export class ReleaseStore extends BaseResourceStore<IReleaseProjectItem> {
    constructor(services: WorkbenchPageServices) {
        super(services);
        makeObservable(this, {
            pendingStateChanges: observable,
            saving: observable,
            updateReleaseState: action,
            updateItem: override,
            changeCurrentPage: override,
            setPageData: override,
            getList: override,
            destroy: override,
        })
    }

    getListApiUrl = '/api/release/pageList';
    deleteApiUrl = '/api/release/batchDel';
    protected retainSearchValue = true;
    protected correctOutOfRangePage = true;
    private requestedPage = 1;
    pendingStateChanges = new Set<string>();
    saving = false;

    changeCurrentPage(page: number) {
        this.requestedPage = page;
        this.getList();
    }

    getList(extraParams: Record<string, unknown> = {}) {
        super.getList({current: this.requestedPage, ...extraParams});
    }

    setPageData(pageData: IPage<IReleaseProjectItem>) {
        this.requestedPage = pageData.current;
        super.setPageData(pageData);
    }

    protected processRecords(records: IReleaseProjectItem[]) {
        records.forEach((item) => item.key = item.id);
    }

    async updateItem() {
        if (this.saving) return;
        const {id, name, expirationDate, encrypt, password} = this.currentItem;
        if (!id) return;
        const context = this.captureRequestContext();
        this.saving = true;
        try {
            const encryptedPassword = password ? await HybridCryptoUtil.encryptRequest(password, this.services) : undefined;
            if (!this.isRequestContextCurrent(context)) return;
            const result = await this.services.post<boolean>('/api/release/update', {id, name, expirationDate, encrypt, password: encryptedPassword});
            if (!this.isRequestContextCurrent(context)) return;
            if (result !== true) {
                if (result !== null) this.services.globalMessage.error(liveText('保存失败'));
                return;
            }
            this.setModalVisible(false);
            this.getList();
            this.services.globalMessage.success(liveText('操作成功'));
        } catch {
            if (this.isRequestContextCurrent(context)) this.services.globalMessage.error(liveText('保存失败'));
        } finally {
            if (this.isRequestContextCurrent(context)) runInAction(() => { this.saving = false; });
        }
    }

    async updateReleaseState(id: string, state: boolean) {
        if (this.pendingStateChanges.has(id)) return;
        const context = this.captureRequestContext();
        this.pendingStateChanges.add(id);
        try {
            const result = await this.services.post<boolean>('/api/release/update', {id, state: state ? 1 : 0});
            if (!this.isRequestContextCurrent(context)) return;
            if (result === true) {
                runInAction(() => {
                    const record = this.pageData.records.find(item => item.id === id);
                    if (record) record.state = state;
                });
                this.services.globalMessage.success(liveText('操作成功'));
            } else if (result !== null) {
                this.services.globalMessage.error(liveText('操作失败'));
            }
            this.getList();
        } finally {
            if (this.isRequestContextCurrent(context)) runInAction(() => { this.pendingStateChanges.delete(id); });
        }
    }

    async deleteReleases(ids: string[]) {
        const context = this.captureRequestContext();
        const result = await this.services.post<boolean>(this.deleteApiUrl, ids);
        if (!this.isRequestContextCurrent(context)) return false;
        if (result !== true) {
            if (result !== null) this.services.globalMessage.error(liveText('删除失败'));
            return false;
        }
        this.getList();
        this.services.globalMessage.success(liveText('删除成功'));
        return true;
    }

    destroy() {
        super.destroy();
        this.requestedPage = 1;
        this.pendingStateChanges.clear();
        this.saving = false;
    }
}

