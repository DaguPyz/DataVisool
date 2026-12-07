/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {getContext} from '@/visloom/index.ts';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {LocalizedText} from '@datavisool/ui/basic';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {Button, Dialog, Tag} from "@datavisool/ui";
import {IconWarning, IconCheckSmall, IconDatabaseHistory, IconHistory, IconSave, IconClock} from "@datavisool/icons";
import {useEffect, useRef, useState} from 'react';
import './RestoreLocalStorage.less';
import {restoreAutoSave} from "./AutoSaveManager.ts";
import type {startProjectAutoSave} from './projectAutoSaveSession.ts';

type Snapshot = Awaited<ReturnType<typeof restoreAutoSave>>[number];

type Recovery = Pick<ReturnType<typeof startProjectAutoSave>, 'snapshotKey' | 'errorKey' | 'canEdit' | 'restoreSnapshot' | 'cancelRestore'>;

const RestoreLocalStorage = ({onClose, session}: {onClose(): void; session: Recovery}) => {
    const globalMessage = getContext().get(globalMessageKey);
    const uiTranslate = useDataVisoolUITranslate();
    const {snapshotKey, errorKey, canEdit, restoreSnapshot, cancelRestore} = session;
    const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
    const [data, setData] = useState<Snapshot[]>([]);
    const [restoring, setRestoring] = useState(false);
    const live = useRef(false);
    const hasErr = localStorage.getItem(errorKey) === '1';
    const selectedSnapshot = selectedIndex !== null ? data[selectedIndex] : null;
    const latestSaveTime = data[0]?.saveTime;

    const formatSaveTime = (saveTime: number) => {
        return new Date(saveTime).toLocaleString('zh-CN', {
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
        });
    }

    useEffect(() => {
        live.current = true;
        return () => {
            live.current = false;
            cancelRestore();
        };
    }, [cancelRestore]);

    useEffect(() => {
        setSelectedIndex(null);
        let active = true;
        setData([]);
        void restoreAutoSave(snapshotKey).then(list => {
            if (active) setData(list.sort((a, b) => b.saveTime - a.saveTime));
        }).catch(error => {
            if (active) console.error('读取本地快照失败', error);
        });
        return () => { active = false; };
    }, [snapshotKey]);

    const closeModal = () => {
        if (!canEdit()) return;
        cancelRestore();
        onClose();
        localStorage.removeItem(errorKey);
    };

    const handleRestore = async () => {
        if (!canEdit() || !selectedSnapshot || restoring) return;
        setRestoring(true);
        try {
            const restored = selectedSnapshot.content !== null && await restoreSnapshot(selectedSnapshot.content);
            if (!live.current || !canEdit()) return;
            if (restored) {
                closeModal();
                globalMessage.success(<LocalizedText source={"项目已恢复"}/>);
            } else {
                globalMessage.error(<LocalizedText source={"备份数据错误，无法恢复"}/>);
            }
        } catch (error) {
            if (live.current && canEdit()) {
                console.error('恢复本地快照失败', error);
                globalMessage.error(<LocalizedText source={"备份数据错误，无法恢复"}/>);
            }
        } finally {
            if (live.current) setRestoring(false);
        }
    };

    return (
        <Dialog title={<div className="restore-title">
            <span className="restore-title-icon" aria-hidden="true">
                <IconDatabaseHistory size={20} strokeWidth={0.875}/>
            </span>
            <span className="restore-title-copy">
                <span className="restore-title-main">{hasErr ? uiTranslate("错误快照恢复") : uiTranslate("本地快照恢复")}</span>
                <span className="restore-title-sub">{uiTranslate("从本地自动保存记录中恢复当前项目")}</span>
            </span>
        </div>}
                open={true}
                onClose={closeModal}
                centered
                mask
                showClose
                width={720}
                height="min(720px, calc(100dvh - 32px))"
                className="restore-local-storage-modal">
            <div className="restore-modal-content">
                <div className="restore-modal-main">
                    {hasErr && (
                        <div className="restore-notice" role="status">
                            <IconWarning size={18} strokeWidth={0.875} aria-hidden="true"/>
                            <div className="restore-notice-copy">
                                <span className="restore-notice-title">{uiTranslate("检测到项目异常")}</span>
                                <span>{uiTranslate("请选择错误前的可用快照，点击“恢复”还原项目。")}</span>
                            </div>
                        </div>
                    )}

                    <div className="restore-section">
                        <div className="restore-section-heading">
                            <div className="restore-section-title">
                                <IconHistory size={18} strokeWidth={0.875} aria-hidden="true"/>
                                <span>{uiTranslate("快照列表")}</span>
                                <Tag bordered={false}>{data.length} {uiTranslate("条")}</Tag>
                            </div>
                            <span className="restore-latest-save">
                                {uiTranslate("最新保存")}{" "}{latestSaveTime ? formatSaveTime(latestSaveTime) : '-'}
                            </span>
                        </div>

                        <div className="restore-list-container" role="group" aria-label={uiTranslate("选择要恢复的快照")}>
                            {data.length === 0 && (
                                <div className="restore-empty-state">
                                    <IconHistory size={32} strokeWidth={0.75} aria-hidden="true"/>
                                    <span className="restore-empty-title">{uiTranslate("暂无本地快照")}</span>
                                    <span>{uiTranslate("当前没有可恢复的本地快照。")}</span>
                                </div>
                            )}

                            {data.map((item, index) => {
                                const diffInMinutes = Math.floor((Date.now() - item.saveTime) / (1000 * 60));
                                const isWarning = diffInMinutes > 60;
                                const isSelected = selectedIndex === index;

                                return (
                                    <button
                                        type="button"
                                        key={item.saveTime + '-' + index}
                                        className={
                                            `restore-list-item ` + (isSelected ? 'restore-list-item-selected' : '')
                                        }
                                        aria-pressed={isSelected}
                                        onClick={() => setSelectedIndex(index)}
                                    >
                                        <span className="restore-item-select" aria-hidden="true">
                                            {isSelected && <IconCheckSmall size={14} strokeWidth={0.875}/>}
                                        </span>

                                        <span className="restore-item-main">
                                            <span className="restore-item-line">
                                                <span className="restore-item-name" title={item.meta.name}>{item.meta.name}</span>

                                                <span
                                                    className={
                                                        `restore-item-time ` +
                                                        (isWarning ? 'restore-item-time-warning' : 'restore-item-time-normal')
                                                    }
                                                >
                                                    {diffInMinutes} {uiTranslate("分钟前")}</span>
                                            </span>
                                            <span className="restore-item-meta">
                                                <span>
                                                    <IconSave size={14} strokeWidth={0.875} aria-hidden="true"/>
                                                    {uiTranslate("自动保存")}</span>
                                                <span>
                                                    <IconClock size={14} strokeWidth={0.875} aria-hidden="true"/>
                                                    {formatSaveTime(item.saveTime)}
                                                </span>
                                            </span>
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>
                <div className="restore-modal-footer">
                    <div className="restore-selection" aria-live="polite">
                        <span className="restore-selection-label">{selectedSnapshot ? uiTranslate("已选择快照") : uiTranslate("未选择快照")}</span>
                        <span className="restore-selection-value" title={selectedSnapshot?.meta?.name}>
                            {selectedSnapshot ? `${selectedSnapshot.meta.name || uiTranslate("未命名项目")} · ${formatSaveTime(selectedSnapshot.saveTime)}` : uiTranslate("请先在列表中选择一个版本")}
                        </span>
                    </div>
                    <div className="restore-footer-actions">
                        <Button onClick={closeModal} type="default" className="restore-cancel-btn">
                            {uiTranslate("取消")}</Button>
                        <Button
                            type="primary"
                            className="restore-confirm-btn"
                            disabled={!selectedSnapshot || restoring}
                            onClick={handleRestore}>
                            {uiTranslate("恢复")}</Button>
                    </div>
                </div>
            </div>
        </Dialog>
    );
}

export default RestoreLocalStorage;
