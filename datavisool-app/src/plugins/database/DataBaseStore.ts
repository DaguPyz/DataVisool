/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */
import type {IDataSource} from "@/api/DatabaseTypes.ts";
import type {WorkbenchPageServices} from "@/shared/workbench/pageServices.ts";

import {action, makeObservable, observable, runInAction} from "mobx";
import {createElement} from "react";
import {LocalizedText} from "@datavisool/ui/basic";
import {EncryptResult, HybridCryptoUtil} from "@/util/HybridCryptoUtil.ts";
import {BaseResourceStore} from "@/shared/resources/BaseResourceStore.ts";

const liveText = (source: string) => createElement(LocalizedText, {source});

export class DataBaseStore extends BaseResourceStore<IDataSource> {
    submitting = false;

    constructor(services: WorkbenchPageServices) {
        super(services);
        makeObservable(this, {
            submitting: observable,
            testConnect: action.bound,
            openDataSourceEditor: action.bound,
            doCreateOrUpdateDataSource: action.bound
        })
    }

    getListApiUrl = '/api/commonDatabase/pageList';
    deleteApiUrl = '/api/commonDatabase/batchDel';
    protected retainSearchValue = true;
    protected correctOutOfRangePage = true;

    protected processRecords(records: IDataSource[]): void {
        super.processRecords(records);
        records.forEach(item => {
            item.type = item!.type;
        })
    }

    testConnect = (id: string) => {
        this.services.globalMessage.open({
            key: 'testDBConnect',
            content: liveText('正在测试数据库连接，请稍后...'),
            type: 'loading',
            duration: 0
        });
        this.services.get<boolean>(`/api/commonDatabase/test/${id}`).then(res => {
            this.services.globalMessage.destroy('testDBConnect');
            if (res === true)
                this.services.globalMessage.success(liveText('连接正常'));
            if (res === false)
                this.services.globalMessage.error(liveText('数据连接不存在'));
        })
    }

    openDataSourceEditor = (id: string) => {
        const context = this.captureRequestContext();
        const clientKey = HybridCryptoUtil.getClientPublicKey();
        this.services.post<EncryptResult>('/api/commonDatabase/get', {id, key: clientKey}, {signal: this.readSignal}).then(res => {
            if (res !== null && this.isRequestContextCurrent(context)) {
                const data = HybridCryptoUtil.decryptResponse(res);
                this.setCurrentItem(JSON.parse(data as string) as IDataSource);
                this.setModalVisible(true);
            }
        })
    }

    doCreateOrUpdateDataSource = async (data: IDataSource) => {
        if (this.submitting) return;
        const context = this.captureRequestContext();
        this.submitting = true;
        try {
            const encoded = await HybridCryptoUtil.encryptRequest(JSON.stringify(data), this.services, this.readSignal);
            if (!this.isRequestContextCurrent(context)) return;
            const path = data.id ? '/api/commonDatabase/update' : '/api/commonDatabase/add';
            const result = await this.services.post<string | boolean>(path, encoded);
            if (!this.isRequestContextCurrent(context) || result === null) return;
            if (result === false) {
                this.services.globalMessage.error(liveText('数据连接不存在'));
                return;
            }
            this.services.globalMessage.success(liveText('操作成功'));
            this.getList();
            this.setModalVisible(false);
        } catch {
            if (this.isRequestContextCurrent(context))
                this.services.globalMessage.error(liveText('操作失败'));
        } finally {
            runInAction(() => {
                this.submitting = false;
            });
        }
    }
}

