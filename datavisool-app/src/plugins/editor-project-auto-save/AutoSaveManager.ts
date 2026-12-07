/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */
import localforage from 'localforage';
import {Base64Util} from "@datavisool/sdk";

// 初始配置
const storageOptions = {
    name: 'AutoSaveDB',
    storeName: 'autosave_store'
};
const snapshots = localforage.createInstance(storageOptions);

// 保存结构类型
export interface IAutoSaveData {
    encoded: string;
    meta: {id?: string; name?: string; [key: string]: unknown};
    saveTime: number;
}

const MAX_LIST_SIZE = 10;

/**
 * 获取当前 key 下的保存列表
 */
async function getSaveList(key: string): Promise<IAutoSaveData[]> {
    const list = await snapshots.getItem<IAutoSaveData[]>(key);
    return Array.isArray(list) ? list : [];
}

function withNewSnapshot(value: unknown, item: IAutoSaveData): IAutoSaveData[] {
    const list: IAutoSaveData[] = Array.isArray(value) ? value : [];
    return [...list, item].slice(-MAX_LIST_SIZE);
}

function appendIndexedSnapshot(key: string, item: IAutoSaveData): Promise<void> {
    return new Promise((resolve, reject) => {
        const connection = indexedDB.open(storageOptions.name);
        connection.onerror = () => reject(connection.error);
        connection.onsuccess = () => {
            const db = connection.result;
            try {
                // Keep the read and write in one transaction so tabs cannot overwrite each other's append.
                const transaction = db.transaction(storageOptions.storeName, 'readwrite');
                transaction.oncomplete = () => { db.close(); resolve(); };
                transaction.onabort = () => {
                    db.close();
                    reject(transaction.error ?? new Error('IndexedDB snapshot write was aborted.'));
                };
                const store = transaction.objectStore(storageOptions.storeName);
                const read = store.get(key);
                read.onsuccess = () => {
                    try {
                        store.put(withNewSnapshot(read.result, item), key);
                    } catch (error) {
                        reject(error);
                        transaction.abort();
                    }
                };
            } catch (error) {
                db.close();
                reject(error);
            }
        };
    });
}

async function appendToSaveList(key: string, item: IAutoSaveData) {
    await snapshots.ready();
    if (snapshots.driver() === localforage.INDEXEDDB) return appendIndexedSnapshot(key, item);
    await snapshots.setItem(key, withNewSnapshot(await getSaveList(key), item));
}

/**
 * 恢复列表（返回全部历史记录）
 */
export async function restoreAutoSave(
    key: string
): Promise<Array<{
    content: string | null;
    meta: IAutoSaveData['meta'];
    saveTime: number;
}>> {
    const list = await getSaveList(key);
    if (!list.length) {
        return [];
    }

    return list.flatMap(item => {
        if (!item?.meta || typeof item.meta !== 'object' || !Number.isFinite(item.saveTime)) return [];
        let content: string | null = null;
        try {
            content = Base64Util.fromBase64(item.encoded);
        } catch {
            // An unreadable entry can still be selected and reported without losing the other backups.
        }
        return [{content, meta: item.meta, saveTime: item.saveTime}];
    });
}

/**
 * 单次保存（手动触发）
 */
export async function singleSave(
    key: string,
    dataProvider: () => string,
    metaProvider?: () => IAutoSaveData['meta']
) {
    const raw = dataProvider();
    const encoded = Base64Util.toBase64(raw);
    const metadata = metaProvider ? metaProvider() : {};

    const saveItem: IAutoSaveData = {
        encoded,
        meta: metadata,
        saveTime: Date.now()
    };

    await appendToSaveList(key, saveItem);
}
