/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {observer} from 'mobx-react';
import {
    IconChevronRight, IconHierarchy, IconInfo, IconLayers, IconLineChart, IconLink,
    IconRemove, IconTarget, IconText, IconUnlink, IconWarning,
} from '@datavisool/icons';
import {Button, Dialog} from '@datavisool/ui';
import {LocalizedText, useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {CanvasRepairAnalysis, CanvasRepairIssue, EditorCanvasRepairService} from '@datavisool/sdk/plugin/contracts/editorCanvasRepair';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import type {ILayerItem} from '@datavisool/sdk/types';
import {getContext} from '@/visloom/index.ts';
import healthyDiagram from './canvas-repair-healthy.webp';
import './CanvasRepairModal.less';

const issueLabels: Record<CanvasRepairIssue['type'], string> = {
    'missing-header': '头指针缺失',
    'missing-tail': '尾指针缺失',
    'missing-layer': '图层引用缺失',
    'cycle': '循环引用',
    'duplicate-layer': '重复引用',
    'tail-mismatch': '尾指针不一致',
};

function HealthyResult({analysis}: {analysis: CanvasRepairAnalysis}) {
    const t = useDataVisoolUITranslate();
    const rows = [
        {label: t('总图层'), value: analysis.layerCount, Icon: IconLayers},
        {label: t('可达图层'), value: analysis.reachableCount, Icon: IconLink},
        {label: t('孤儿节点'), value: analysis.orphanCount, Icon: IconHierarchy},
        {label: t('链路问题'), value: analysis.issues.length, Icon: IconUnlink},
    ];
    return (
        <div className="canvas-repair-healthy">
            <div className="canvas-repair-state">
                <img src={healthyDiagram} width={176} height={176} alt=""/>
                <h2>{t('链路正常')}</h2>
                <span>{t('当前画布无需修复')}</span>
            </div>
            <section className="canvas-repair-results">
                <h2>{t('检查结果')}</h2>
                <dl>
                    {rows.map(({label, value, Icon}) => (
                        <div key={label}>
                            <dt><Icon size={20} strokeWidth={1.6}/>{label}</dt>
                            <dd>{value}</dd>
                        </div>
                    ))}
                </dl>
            </section>
        </div>
    );
}

function IssueDescription({issue}: {issue: CanvasRepairIssue}) {
    const t = useDataVisoolUITranslate();
    const {type, layerId, relatedId} = issue;
    if (type === 'tail-mismatch' && layerId && relatedId)
        return t('当前指向图层 {current}，实际末尾为图层 {tail}', {current: layerId, tail: relatedId});
    if (layerId && type === 'missing-header') return t('头指针指向的图层 {id} 不存在', {id: layerId});
    if (layerId && type === 'missing-tail') return t('尾指针指向的图层 {id} 不存在', {id: layerId});
    if (layerId && type === 'missing-layer') return t('图层引用缺失，无法继续遍历 {id}', {id: layerId});
    return t(issue.message);
}

function OrphanRow({id, layer, onLocate}: {id: string; layer: ILayerItem; onLocate(id: string): void}) {
    const t = useDataVisoolUITranslate();
    const Icon = layer.type === 'BaseText' ? IconText : layer.type === 'AntdBaseLine' ? IconLineChart : IconLayers;
    const name = layer.name || t('未命名图层');
    return (
        <li className="canvas-repair-orphan-item">
            <details>
                <summary>
                    <Icon size={19} strokeWidth={1.8}/>
                    <span className="canvas-repair-layer-name" title={name}>{name}</span>
                    <span className="canvas-repair-layer-id" title={id}>{id}</span>
                    <IconChevronRight size={14} className="canvas-repair-chevron"/>
                </summary>
                <div className="canvas-repair-meta">
                    <span>{t('图层类型')} <code>{layer.type || '–'}</code></span>
                    <span>ID <code>{id}</code></span>
                    {(['order', 'pid', 'prev', 'next'] as const).map(key => (
                        <span key={key}>{key} <code>{layer[key] ?? '–'}</code></span>
                    ))}
                </div>
            </details>
            <Button type="link" icon={<IconTarget size={18}/>} onClick={() => onLocate(id)}>{t('定位')}</Button>
        </li>
    );
}

interface CanvasRepairModalProps {
    canvasRepair: EditorCanvasRepairService;
    sceneVersion: number;
    onClose(): void;
    canEdit(): boolean;
}

const CanvasRepairModal = observer(({canvasRepair, sceneVersion, onClose, canEdit}: CanvasRepairModalProps) => {
    const globalMessage = getContext().get(globalMessageKey);
    const t = useDataVisoolUITranslate();
    const analysis = canvasRepair.readRepairAnalysis(sceneVersion);
    if (!analysis) {
        return <Dialog title={t('画布修复')} onClose={onClose} centered mask showClose>
            <span role="alert">{t('画布修复暂时无法准备，请重试。')}</span>
        </Dialog>;
    }

    const {issues, orphanIds, orphanLayers, orphanCount, reachableCount, layerCount} = analysis;
    const hasOrphans = orphanIds.length > 0;
    const healthy = !hasOrphans && !issues.length;
    const canRepairTail = !!analysis.renderTailId && analysis.layerTail !== analysis.renderTailId;
    const handleDeleteAll = () => {
        if (!canEdit() || !hasOrphans || !canvasRepair.deleteRepairOrphans(sceneVersion, orphanIds)) return;
        globalMessage.success(<LocalizedText source="已删除 {count} 个孤儿节点" values={{count: orphanCount}}/>);
        onClose();
    };
    const handlePrependAll = () => {
        if (!canEdit() || !hasOrphans || !canvasRepair.prependRepairOrphans(sceneVersion, orphanIds)) return;
        globalMessage.success(<LocalizedText source="已将 {count} 个孤儿节点追加到画布前端" values={{count: orphanCount}}/>);
        onClose();
    };
    const handleRepairTail = () => {
        if (!canEdit() || !canRepairTail || !canvasRepair.repairTailPointer(sceneVersion)) return;
        globalMessage.success(<LocalizedText source="已修复尾指针"/>);
        onClose();
    };
    const handleLocate = (id: string) => {
        if (canEdit()) canvasRepair.locateRepairLayer(sceneVersion, id);
    };

    return (
        <Dialog title={t('画布修复')} onClose={onClose} centered mask showClose width={healthy ? 688 : 712}
                className={healthy ? 'canvas-repair-modal-dialog' : 'canvas-repair-modal-dialog has-problems'}>
            <div className="canvas-repair-scroll-region">
                {healthy ? <HealthyResult analysis={analysis}/> : <>
                    <div className="canvas-repair-overview">
                        <span role="status">
                            <IconWarning size={22} strokeWidth={1.7}/>
                            {t('发现 {issueCount} 处链路异常，{orphanCount} 个孤儿节点', {issueCount: issues.length, orphanCount})}
                        </span>
                        <span>{t('可达图层')} <b>{reachableCount} / {layerCount}</b></span>
                    </div>
                    {issues.length > 0 && (
                        <section className="canvas-repair-section" aria-labelledby="canvas-repair-issues-title">
                            <h2 id="canvas-repair-issues-title"><IconUnlink size={21} strokeWidth={1.6}/>{t('链路异常')}</h2>
                            <ul className="canvas-repair-issues">
                                {issues.map((issue, index) => (
                                    <li key={index}>
                                        <div>
                                            <strong>{t(issueLabels[issue.type])}</strong>
                                            <p><IssueDescription issue={issue}/></p>
                                        </div>
                                        {canRepairTail && (issue.type === 'tail-mismatch' || issue.type === 'missing-tail') && (
                                            <Button type="default" onClick={handleRepairTail}>{t('修复尾指针')}</Button>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                    {hasOrphans && (
                        <section className="canvas-repair-section" aria-labelledby="canvas-repair-orphans-title">
                            <div className="canvas-repair-orphans-heading">
                                <h2 id="canvas-repair-orphans-title"><IconHierarchy size={21} strokeWidth={1.6}/>{t('孤儿节点')}</h2>
                                <Button type="link" icon={<IconRemove size={17}/>} onClick={handleDeleteAll}>
                                    {t('删除全部孤儿节点')}
                                </Button>
                            </div>
                            <ul>
                                {orphanLayers.map((layer, index) => (
                                    <OrphanRow key={orphanIds[index]} id={orphanIds[index]} layer={layer} onLocate={handleLocate}/>
                                ))}
                            </ul>
                        </section>
                    )}
                </>}
            </div>
            <div className="canvas-repair-footer-actions">
                {(healthy || hasOrphans) && (
                    <span className="canvas-repair-hint">
                        <IconInfo size={17}/>
                        {healthy ? t('追加图层时会保留 ID、坐标和样式') : t('追加后保留图层 ID、坐标和样式')}
                    </span>
                )}
                <Button type={healthy ? 'primary' : 'default'} onClick={onClose}>{t(healthy ? '关闭' : '取消')}</Button>
                {hasOrphans && <Button type="primary" onClick={handlePrependAll}>{t('追加到画布前端')}</Button>}
            </div>
        </Dialog>
    );
});

export default CanvasRepairModal;
