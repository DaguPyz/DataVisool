/* Licensed under the DataVisool License. */
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {useEffect, useMemo, useRef, useState} from 'react';
import type {EditorAiEditingSession, EditorAiReview} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import type {EditorProjectActions} from '@datavisool/sdk/plugin/contracts/editorProject';
import {IconCheck, IconPencil, IconX} from '@datavisool/icons';

type Props = {
    review: EditorAiReview;
    session: EditorAiEditingSession;
    project: EditorProjectActions;
    ids: string[];
    locked: boolean;
    receipt: string;
    select(ids: string[]): void;
    comment(name: string): void;
    report(message: string): void;
    close(): void;
};

export default function ReviewPane({review, session, project, ids, locked, receipt, select, comment, report, close}: Props) {
    const t = useDataVisoolUITranslate();
    const {canvas, changes, revision} = review;
    const viewport = useRef<HTMLDivElement>(null);
    const [fit, setFit] = useState(0.3);
    const [zoom, setZoom] = useState(1);
    const [before, compare] = useState(false);
    const [multi, setMulti] = useState(false);
    const [saving, setSaving] = useState(false);
    const [conflict, setConflict] = useState(false);
    const [focus, setFocus] = useState('');
    const [expanded, expand] = useState(false);
    const scale = fit * zoom;
    useEffect(() => {
        const observer = new ResizeObserver(([{contentRect}]) => {
            setFit(Math.min(contentRect.width / Math.max(1,canvas.width), contentRect.height / Math.max(1,canvas.height)));
        });
        observer.observe(viewport.current!);
        return () => observer.disconnect();
    }, [canvas.width, canvas.height]);
    const groups = useMemo(() => {
        const result = new Map<string, string[]>();
        const names = new Map(canvas.components.map(item => [item.id, item.name]));
        for (const component of canvas.components) {
            if (component.type === 'group') continue;
            const group = names.get(String(component.layer.pid)) || changes.find(item => item.id === component.id)?.group;
            if (group && group !== '画布') result.set(group, [...result.get(group) ?? [],component.id]);
        }
        return [...result];
    }, [canvas, changes]);
    const render = useMemo(() => review.render(before), [review,before]);
    const choose = (id: string, add: boolean) => {
        select(!add ? [id] : ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id]);
        setFocus(id);
    };
    const locate = (id: string, deleted: boolean) => {
        compare(deleted);
        setFocus(id);
        select(deleted ? [] : [id]);
        requestAnimationFrame(() => viewport.current?.querySelector('[data-focused=true]')?.scrollIntoView({block:'center',inline:'center'}));
    };
    const perform = async (action: 'apply'|'save'|'discard'|'undo') => {
        try {
            if (!session.isActive() || project.rootProjectId !== session.scope.rootId || project.canEdit?.() === false)
                throw new Error('项目、页面或编辑权限已变化');
            if (action === 'discard') {
                session.discardReview();
                report('已放弃草稿，画布保持不变');
            } else if (action === 'apply') {
                if (!session.applyReview(revision)) {
                    setConflict(true);
                    compare(true);
                    return;
                }
                report('已应用到画布，尚未保存');
            } else if (action === 'undo') {
                if (!session.undoReview()) throw new Error('画布已变化，无法撤销这次应用');
                report('已撤销本次应用，尚未保存');
            } else {
                setSaving(true);
                const saved = await project.save();
                if (session.isActive()) report(saved ? '已保存' : '保存失败，尚未保存');
                return;
            }
            setConflict(false);
            compare(false);
            setFocus('');
            select([]);
        } catch (error) { report(error instanceof Error ? error.message : String(error)); }
        finally { setSaving(false); }
    };
    return <aside className={'aw-review' + (expanded ? ' expanded' : '')}>
        <header><strong>{t('画布审查')}</strong><span className="aw-muted">{canvas.width} × {canvas.height}</span>
            <div className="aw-fill"/>
            <button aria-pressed={before} onClick={() => compare(true)}>{t('修改前')}</button>
            <button aria-pressed={!before} onClick={() => compare(false)}>{t('草稿')}</button>
            <button onClick={() => expand(!expanded)}>{expanded ? t('还原') : t('放大')}</button>
            <button aria-label={t('收起画布审查')} onClick={close}><IconX size={16}/></button></header>
        <div className="aw-row"><strong>{ids.length ? '已选 ' + ids.length + ' 个组件' : t('整个画布')}</strong>
            <button aria-pressed={multi} onClick={() => setMulti(!multi)}>{t('多选')}</button>
            <button onClick={() => select([])}>{t('清除选择')}</button><div className="aw-fill"/>
            <button aria-label={t('缩小')} onClick={() => setZoom(Math.max(.5, zoom-.25))}>−</button>
            <button onClick={() => setZoom(1)}>{Math.round(zoom*100)}%</button>
            <button aria-label={t('放大')} onClick={() => setZoom(Math.min(4,zoom+.25))}>＋</button></div>
        <div className="aw-viewport" ref={viewport}>
            <div style={{position:'relative',width:canvas.width*scale,height:canvas.height*scale,margin:'auto',flexShrink:0}}>
                <div className="aw-surface" style={{width:canvas.width,height:canvas.height,transform:'scale('+scale+')'}}>{render}</div>
                {(before ? review.original : canvas).components.filter(item => item.type !== 'group').map(({id,name,layer}) =>
                    <button key={id} className="aw-hotspot" disabled={before} title={name || id}
                        aria-label={name || id} aria-pressed={ids.includes(id)} data-focused={focus === id}
                        style={{left:Number(layer.x)*scale,top:Number(layer.y)*scale,width:Number(layer.width)*scale,height:Number(layer.height)*scale}}
                        onClick={event => choose(id, multi || event.shiftKey)}>{ids.includes(id) && <IconCheck size={14}/>}</button>)}
            </div>
        </div>
        <div className="aw-row aw-groups"><button aria-pressed={!ids.length} onClick={() => select([])}>{t('整屏')}</button>
            {groups.map(([name, group]) => <button key={name} onClick={() => select(group)}>{name}</button>)}
            <div className="aw-fill"/><button disabled={!ids.length} onClick={() => comment('选中的 ' + ids.length + ' 个组件')}><IconPencil size={13}/>{t('调整所选')}</button></div>
        <div className="aw-changes">
            <strong>{t('本次变更')}　{changes.length}</strong>
            {(['新增','修改','删除'] as const).map(kind => <small key={kind}>{t(kind)} {changes.filter(item => item.kind === kind).length}</small>)}
            {[...new Set(changes.map(item => item.group))].map(group => <section key={group}><b>{group}</b>
                {changes.filter(item => item.group === group).map(item =>
                    <div key={item.id} className="aw-line"><button onClick={() => locate(item.id, item.kind === '删除')}>{item.name}</button>
                        <span data-kind={item.kind}>{t(item.kind)}</span>
                        <button title={t('带入对话')} onClick={() => {locate(item.id,item.kind === '删除'); comment(item.name);}}><IconPencil size={14}/></button></div>)}
            </section>)}
        </div>
        {(conflict || review.conflicted) && <p role="alert">原画布已变化，草稿已保留。请对比最新画布，核对后放弃草稿或重新生成。</p>}
        <footer><span>{changes.length ? t('草稿待确认') : receipt || t('暂无待确认变更')}</span><div className="aw-fill"/>
            {changes.length ? <><button disabled={saving || locked} onClick={() => perform('discard')}>{t('放弃草稿')}</button>
                <button className="aw-primary" disabled={locked || saving || review.conflicted || conflict} onClick={() => perform('apply')}><IconCheck size={15}/>{t('应用整屏草稿')}</button></>
                : <>{review.canUndo && <button disabled={locked || saving} onClick={() => perform('undo')}>{t('撤销本次应用')}</button>}
                    <button className="aw-primary" disabled={locked || saving} onClick={() => perform('save')}>{saving ? t('保存中…') : t('保存项目')}</button></>}
        </footer>
    </aside>;
}
