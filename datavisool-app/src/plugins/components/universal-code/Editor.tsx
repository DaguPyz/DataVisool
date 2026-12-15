/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useEffect, useRef, useState, type PointerEvent as ReactPointerEvent} from 'react';
import {createPortal} from 'react-dom';
import {cloneDeep, isEqual} from 'lodash';
import type {ConfigPanelProps} from '@datavisool/sdk/host';
import type {DynamicScriptsService} from '@datavisool/sdk/plugin/contracts/dynamicScripts';
import {useConfigDraft} from '@/shared/designer/useConfigDraft.ts';
import {type CodeConfig, type Program, emptyProgram, validate} from './model.ts';
import {locate, type Port} from './portCode.ts';
import {sales, salesExample} from './example/sales.ts';
import {Glyph, Tool} from './Glyph.tsx';
import {Preview} from './Preview.tsx';
import {usePreview} from './usePreview.ts';
import {Sidebar} from './Sidebar.tsx';
import {SourcePane, type Language, type Location} from './SourcePane.tsx';
import './Editor.less';

const dataLabels: Record<string, string> = {
    static: '静态数据',
    api: '接口 (API)',
    commonApi: '公共 API',
    database: '数据库',
    globalVariable: '全局变量',
    webSocket: 'WebSocket',
    mqtt: 'MQTT',
};

function useLayout() {
    const work = useRef<HTMLDivElement>(null);
    const [folded, fold] = useState(() => window.innerWidth <= 650);
    const [focus, setFocus] = useState<'code' | 'preview'>();
    useEffect(() => {
        const narrow = matchMedia('(max-width:650px)');
        const change = () => fold(narrow.matches);
        narrow.addEventListener('change', change);
        return () => narrow.removeEventListener('change', change);
    }, []);
    const expand = (pane: 'code' | 'preview') => (
        <Tool
            className="focus"
            name={focus === pane ? 'shrink' : 'expand'}
            title={focus === pane ? '恢复布局' : pane === 'code' ? '专注编辑' : '放大预览'}
            onClick={() => setFocus(focus === pane ? undefined : pane)}
        />
    );
    function resize(e: ReactPointerEvent, vertical = false) {
        const box = work.current!;
        const target = e.currentTarget;
        target.setPointerCapture(e.pointerId);
        const rect = box.getBoundingClientRect();
        const move = (event: PointerEvent) => {
            if (vertical) {
                box.style.setProperty(
                    '--console',
                    Math.max(150, Math.min(rect.height - 300, rect.bottom - event.clientY)) + 'px'
                );
            } else {
                const rail = box.querySelector('aside')!.offsetWidth;
                const width = Math.max(350, Math.min(rect.width - rail - 360, rect.right - event.clientX));
                box.style.setProperty('--prev', (width * 100) / rect.width + '%');
            }
        };
        target.addEventListener('pointermove', move as EventListener);
        target.addEventListener(
            'lostpointercapture',
            () => target.removeEventListener('pointermove', move as EventListener),
            {once: true}
        );
    }
    return {work, folded, fold, focus, setFocus, expand, resize};
}

export default function Editor({
    controller,
    listResources,
}: ConfigPanelProps & Pick<DynamicScriptsService, 'listResources'>) {
    const config = controller.getConfig() as CodeConfig;
    const draft = useConfigDraft(config.code, (value) => value ?? emptyProgram());
    const code = draft.current;
    const [exampleDraft, setExampleDraft] = useState<typeof draft>();
    const [language, setLanguage] = useState<Language>(code.javascript ? 'javascript' : 'html');
    const [full, setFull] = useState(false);
    const [error, setError] = useState('');
    const [, redraw] = useState(0);
    const [selected, setSelected] = useState<string>();
    const [location, setLocation] = useState<Location>();
    const root = useRef<HTMLDivElement>(null);
    const layout = useLayout();
    const source = config.data?.sourceType ?? 'static';
    const dataEmpty = source === 'static' && config.data?.value === undefined && !config.data?.staticData;
    const example = exampleDraft === draft && dataEmpty;
    const value = example ? sales : config.data?.value;
    const blank = isEqual(code, emptyProgram());
    const dirty = !isEqual(code, config.code ?? emptyProgram()) || example;
    const preview = usePreview(code, value);
    const refresh = () => redraw((n) => n + 1);
    const update = (patch: Partial<Program>) => {
        draft.current = {...code, ...patch};
        setError('');
        if (patch.javascript !== undefined) setLocation(undefined);
        refresh();
    };
    const leave = () => {
        preview.stop();
        layout.setFocus(undefined);
        setFull(false);
    };
    const open = () => {
        setFull(true);
        if (!blank) preview.run();
    };
    const run = () => {
        setFull(true);
        layout.setFocus(undefined);
        if (!blank) preview.run();
    };
    function apply() {
        try {
            validate(code);
            const patch: Partial<CodeConfig> = {code: cloneDeep(code)};
            if (example)
                patch.data = {sourceType: 'static', value: cloneDeep(sales), staticData: {value: cloneDeep(sales)}};
            controller.update(patch);

            setExampleDraft(undefined);
            setError('');
            leave();
            refresh();
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : String(reason));
        }
    }
    function reveal(port: Port, offset?: number) {
        setSelected(port.id);
        setLanguage('javascript');
        setLocation(offset === undefined ? undefined : {offset});
        if (window.innerWidth <= 650) layout.fold(true);
        if (layout.focus === 'preview') layout.setFocus(undefined);
    }
    function loadExample() {
        const next = salesExample();
        setExampleDraft(draft);
        update(next);
        reveal(next.actions[0], locate(next.javascript, 'actions', next.actions[0].name));
        preview.run(next, sales);
    }
    useEffect(() => {
        if (!full) return;
        const previous = document.activeElement;
        root.current?.focus({preventScroll: true});
        return () => {
            if (previous instanceof HTMLElement && previous.isConnected) previous.focus({preventScroll: true});
        };
    }, [full]);
    const header = (
        <div className="top">
            {full ? (
                <>
                    <div className="brand">
                        <Glyph name="code" />
                    </div>
                    <strong>万能代码组件</strong>
                    <span className="slash">/</span>
                    <span className="instance">{example ? '销售趋势' : config.base?.name}</span>
                    <span className={'dirty' + (dirty ? '' : ' ok')}>
                        <b />
                        {dirty ? '未应用' : '已应用'}
                    </span>
                    <div className="space" />
                </>
            ) : (
                <button className="btn" onClick={open}>
                    <Glyph name="expand" />
                    全屏编辑
                </button>
            )}
            <button className="btn run" onClick={run} title="运行预览">
                <Glyph name="play" />
                运行预览
                {full && <kbd>{navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'} ↵</kbd>}
            </button>
            <button className="btn primary" onClick={apply}>
                <Glyph name="check" />
                应用到画布
            </button>
            {full && (
                <>
                    <span className="bar" />
                    <Tool name="x" title="返回侧栏并保留草稿" onClick={leave} />
                </>
            )}
        </div>
    );
    const view = (
        <div
            ref={root}
            className={'uc-editor ' + (full ? 'uc-wide' : 'uc-compact')}
            tabIndex={-1}
            role={full ? 'dialog' : undefined}
            aria-label="万能代码组件"
            aria-modal={full || undefined}
            onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Escape' && full) {
                    if (layout.focus) layout.setFocus(undefined);
                    else if (preview.tab === 'sim') preview.select('log');
                    else leave();
                } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    run();
                }
            }}
        >
            {header}
            {error && <div role="alert">{error}</div>}
            <div
                ref={layout.work}
                className={'uc-work' + (full && layout.folded ? ' norail' : '')}
                data-focus={layout.focus ?? ''}
            >
                <Sidebar
                    controller={controller}
                    listResources={listResources}
                    code={code}
                    update={update}
                    selected={selected}
                    value={value}
                    dataName={example ? '销售明细' : dataLabels[source] ?? source}
                    compact={!full}
                    fold={() => layout.fold(true)}
                    reveal={reveal}
                    refresh={refresh}
                    data={() => {
                        if (!full) open();
                        layout.setFocus(undefined);
                        preview.select('data');
                    }}
                    simulate={(port) => {
                        setFull(true);
                        layout.setFocus(undefined);
                        preview.simulate(port);
                    }}
                />
                <SourcePane
                    code={code}
                    update={update}
                    language={language}
                    setLanguage={setLanguage}
                    location={location}
                    status={preview.status}
                    expand={full ? layout.expand('code') : null}
                    unfold={full && layout.folded ? () => layout.fold(false) : undefined}
                />
                {full && (
                    <>
                        <div
                            role="separator"
                            aria-label="调节预览宽度"
                            aria-orientation="vertical"
                            className="uc-sizer"
                            onPointerDown={(e) => layout.resize(e)}
                            onDoubleClick={() => layout.work.current?.style.removeProperty('--prev')}
                        />
                        <Preview
                            preview={preview}
                            code={code}
                            value={value}
                            expand={layout.expand('preview')}
                            example={blank && dataEmpty ? loadExample : undefined}
                            onResize={(e) => layout.resize(e, true)}
                        />
                    </>
                )}
            </div>
            {!full && dirty && <span className="draftNotice">草稿尚未应用</span>}
        </div>
    );
    return full ? createPortal(view, document.body) : view;
}
