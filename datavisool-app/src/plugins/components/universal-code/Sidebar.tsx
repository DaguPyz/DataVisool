/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useLayoutEffect, useRef, useState, type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {IdGenerate} from '@datavisool/sdk';
import {DataConfig, type ConfigPanelProps} from '@datavisool/sdk/host';
import type {DynamicScriptsService} from '@datavisool/sdk/plugin/contracts/dynamicScripts';
import {Dialog} from '@datavisool/ui';
import {Dependencies} from './Settings.tsx';
import {Glyph, Tool} from './Glyph.tsx';
import {editPort, locate, portTitle, snippet, type Direction, type Port} from './portCode.ts';
import type {Program} from './model.ts';

interface Props extends ConfigPanelProps {
    code: Program;
    listResources?: DynamicScriptsService['listResources'];
    selected?: string;
    compact: boolean;
    dataName: string;
    value: unknown;
    fold(): void;
    simulate(port: Port): void;
    reveal(port: Port, offset?: number): void;
    update(patch: Partial<Program>): void;
    data(): void;
    refresh(): void;
}
type PopupState =
    | {type: 'port' | 'menu' | 'delete'; kind: Direction; port?: Port; anchor?: DOMRect}
    | {type: 'data' | 'docs' | 'libs'};

function Popover({
    anchor,
    title,
    children,
    close,
    wide = false,
}: {
    anchor?: DOMRect;
    title?: string;
    children: ReactNode;
    close(): void;
    wide?: boolean;
}) {
    const ref = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const box = ref.current!;
        const position = () => {
            const {offsetWidth: w, offsetHeight: h} = box;
            const atLeft = anchor && anchor.left > w + 20 && anchor.right + w + 18 > innerWidth;
            const x = anchor ? (atLeft ? anchor.left - w - 10 : anchor.right + 12) : (innerWidth - w) / 2;
            const y = anchor ? anchor.top - 12 : (innerHeight - h) / 2;
            box.style.left = Math.max(8, Math.min(innerWidth - w - 8, x)) + 'px';
            box.style.top = Math.max(8, Math.min(innerHeight - h - 8, y)) + 'px';
        };
        position();
        const observer = new ResizeObserver(position);
        observer.observe(box);
        window.addEventListener('resize', position);
        if (!box.contains(document.activeElement)) box.focus();
        return () => {
            observer.disconnect();
            window.removeEventListener('resize', position);
        };
    }, [anchor]);
    return createPortal(
        <div
            className={'uc-overlay' + (anchor ? ' light' : '')}
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) close();
            }}
            onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Escape') close();
            }}
        >
            <div
                ref={ref}
                className={'float' + (!title ? ' menu' : '') + (wide ? ' wide' : '')}
                role="dialog"
                aria-modal="true"
                aria-label={title ?? '接口操作'}
                tabIndex={-1}
            >
                {title && (
                    <div className="title">
                        <strong>{title}</strong>
                        <Tool name="x" title="关闭" onClick={close} />
                    </div>
                )}
                {children}
            </div>
        </div>,
        document.body
    );
}

function PortForm({
    code,
    kind,
    port,
    save,
    close,
}: {
    code: Program;
    kind: Direction;
    port?: Port;
    save(code: Program, p: Port, offset?: number): void;
    close(): void;
}) {
    const [text, setText] = useState(port?.name ?? '');
    const [sync, setSync] = useState(true);
    const [error, setError] = useState('');
    const action = kind === 'actions';
    const label = (action ? '动作' : '事件') + '名称';
    const name = text.trim();
    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                if (!name) return setError('请填写' + label);
                if (code[kind].some((p) => p.id !== port?.id && p.name === name))
                    return setError('同一方向的蓝图接口名称不能重复');
                const next = {id: port?.id ?? (action ? 'action_' : 'event_') + IdGenerate.generateId(), name};
                try {
                    const result = editPort(code, kind, port, next, sync);
                    save(result.code, next, result.offset);
                } catch (error) {
                    setError(error instanceof Error ? error.message : String(error));
                }
            }}
        >
            <label>
                {label}
                <input
                    autoFocus
                    value={text}
                    onFocus={(e) => e.target.select()}
                    aria-label={label}
                    onChange={(e) => {
                        setText(e.target.value);
                        setError('');
                    }}
                    placeholder={action ? '例如，更新标题' : '例如，点击标题'}
                />
            </label>
            <pre className="snippet">{snippet(kind, name || label)}</pre>
            <label className="check">
                <input type="checkbox" checked={sync} onChange={(e) => setSync(e.target.checked)} />
                {port ? '同步修改 JavaScript 中的同名引用' : '同时在 JavaScript 中插入示例代码'}
            </label>
            {port && <p>已有连线会保留。仅同步直接写在代码里的名称，动态名称需手动修改。</p>}
            {error && <div role="alert">{error}</div>}
            <div className="foot">
                <button type="button" className="btn" onClick={close}>
                    取消
                </button>
                <button className="btn primary" type="submit">
                    {port ? '确认修改' : action ? '添加动作' : '添加事件'}
                </button>
            </div>
        </form>
    );
}

function Guide() {
    const [message, setMessage] = useState('');
    const methods = [
        ['ctx.container', '组件根元素'],
        ['ctx.libs', '已加载的第三方库'],
        ['ctx.getData()', '读取最新数据'],
        ['ctx.onDataChange(fn)', '收到数据时调用'],
        ["ctx.on('输入动作', fn)", '监听蓝图动作'],
        ["ctx.emit('输出事件', data)", '向蓝图发送事件'],
        ['ctx.onResize(fn)', '尺寸变化时调用'],
        ['ctx.onDestroy(fn)', '销毁前清理资源'],
    ];
    return (
        <>
            {methods.map(([expr, text]) => (
                <div className="api" key={expr}>
                    <div className="space">
                        <code>{expr}</code>
                        <p>{text}</p>
                    </div>
                    <Tool
                        name="copy"
                        title={'复制 ' + expr}
                        onClick={async () => {
                            try {
                                await navigator.clipboard.writeText(expr);
                                setMessage('已复制 ' + expr);
                            } catch {
                                setMessage('请选中代码手动复制');
                            }
                        }}
                    />
                </div>
            ))}
            <p role="status">{message}</p>
        </>
    );
}

export function Sidebar(props: Props) {
    const {code, compact, selected, update, reveal, value} = props;
    const [popup, setPopup] = useState<PopupState>();
    const close = () => setPopup(undefined);
    const [missing, setMissing] = useState<string>();
    function jump(kind: Direction, port: Port) {
        close();
        const offset = locate(code.javascript, kind, port.name);
        setMissing(offset === undefined ? port.id : undefined);
        reveal(port, offset);
    }
    return (
        <aside className="uc-rail">
            <div className="toolbar">
                <Glyph name="branch" />
                <h2>蓝图接口</h2>
                <div className="space" />
                {!compact && <Tool name="rail" title="收起侧栏" onClick={props.fold} />}
            </div>
            <div className="uc-sideContent">
                <div className="uc-ports">
                    {(['actions', 'events'] as const).map((kind) => (
                        <div className="block" key={kind}>
                            <div className="row">
                                {portTitle[kind]}
                                <span className="num">{code[kind].length}</span>
                                <span className="space" />
                                <Tool
                                    name="plus"
                                    title={'添加' + portTitle[kind]}
                                    onClick={(e) =>
                                        setPopup({type: 'port', kind, anchor: e.currentTarget.getBoundingClientRect()})
                                    }
                                />
                            </div>
                            {code[kind].map((port) => (
                                <div key={port.id} className={'item' + (selected === port.id ? ' selected' : '')}>
                                    <button
                                        className="name"
                                        title={'定位 JavaScript 中的「' + port.name + '」'}
                                        onClick={() => jump(kind, port)}
                                    >
                                        <Glyph name={kind === 'actions' ? 'in' : 'out'} />
                                        <span>{port.name}</span>
                                    </button>
                                    {kind === 'actions' && (
                                        <Tool
                                            name="play"
                                            title={'模拟触发「' + port.name + '」'}
                                            className="simulate"
                                            onClick={() => {
                                                jump(kind, port);
                                                props.simulate(port);
                                            }}
                                        />
                                    )}
                                    <Tool
                                        name="more"
                                        title={'管理「' + port.name + '」'}
                                        onClick={(e) =>
                                            setPopup({
                                                type: 'menu',
                                                kind,
                                                port,
                                                anchor: e.currentTarget.getBoundingClientRect(),
                                            })
                                        }
                                    />
                                </div>
                            ))}
                            {missing && selected === missing && code[kind].some((p) => p.id === missing) && (
                                <p className="hint">没有找到直接调用，可在接口文档中查看写法。</p>
                            )}
                        </div>
                    ))}
                </div>
                <section className="section">
                    <div className="group">
                        <Glyph name="box" />
                        <button className="heading" onClick={() => setPopup({type: 'libs'})}>
                            依赖管理
                        </button>
                        <div className="space" />
                        <Tool name="plus" title="添加依赖" onClick={() => setPopup({type: 'libs'})} />
                    </div>
                    {code.dependencies.map((dep) => (
                        <button className="item" key={dep.name} onClick={() => setPopup({type: 'libs'})}>
                            {dep.name === 'echarts' ? (
                                <svg className="glyph echarts" viewBox="0 0 24 24">
                                    <circle cx="12" cy="12" r="10" strokeWidth="2.5" />
                                    <path d="M3 12h14m-9-4h10m-8 8h6" strokeWidth="2.5" />
                                </svg>
                            ) : (
                                <Glyph name="box" />
                            )}
                            <span className="name">{dep.name === 'echarts' ? 'ECharts' : dep.name}</span>
                            <span className="secondary">{dep.version}</span>
                            <Glyph name="more" />
                        </button>
                    ))}
                </section>
                <section className="section">
                    <div className="group">
                        <Glyph name="db" />
                        <h2>数据源</h2>
                        <span className="space" />
                        <Tool name="sliders" title="配置数据源" onClick={() => setPopup({type: 'data'})} />
                    </div>
                    <button className="item uc-dataRow" onClick={props.data} title="查看当前数据">
                        <Glyph name="table" />
                        <span className="name">{props.dataName}</span>
                        <span className="secondary">
                            {Array.isArray(value) ? value.length + ' 条' : value === undefined ? '暂无数据' : '1 条'}
                        </span>
                    </button>
                </section>
            </div>
            <button className="manual" onClick={() => setPopup({type: 'docs'})}>
                <Glyph name="book" />
                接口文档
                <span className="space" />
                <Glyph name="chevron" />
            </button>
            {popup?.type === 'menu' && popup.port && (
                <Popover anchor={popup.anchor} close={close}>
                    <button onClick={() => jump(popup.kind, popup.port!)}>
                        <Glyph name="code" />
                        定位代码
                    </button>
                    <button onClick={() => setPopup({...popup, type: 'port'})}>
                        <Glyph name="pen" />
                        重命名
                    </button>
                    <button className="danger" onClick={() => setPopup({...popup, type: 'delete'})}>
                        <Glyph name="trash" />
                        删除接口
                    </button>
                </Popover>
            )}
            {popup?.type === 'delete' && popup.port && (
                <Popover title={'删除「' + popup.port.name + '」？'} close={close}>
                    <p>应用到画布后会移除关联的蓝图连线。JavaScript 中的代码会保留，可在画布撤销。</p>
                    <div className="foot">
                        <button className="btn" onClick={close}>
                            取消
                        </button>
                        <button
                            className="btn del"
                            onClick={() => {
                                update({[popup.kind]: code[popup.kind].filter((p) => p.id !== popup.port!.id)});
                                close();
                            }}
                        >
                            删除接口
                        </button>
                    </div>
                </Popover>
            )}
            {popup?.type === 'port' && (
                <Popover
                    anchor={popup.anchor}
                    title={(popup.port ? '重命名' : '添加') + portTitle[popup.kind]}
                    close={close}
                >
                    <PortForm
                        kind={popup.kind}
                        port={popup.port}
                        code={code}
                        close={close}
                        save={(next, port, offset) => {
                            update(next);
                            close();
                            setMissing(undefined);
                            reveal(port, offset);
                        }}
                    />
                </Popover>
            )}
            {popup?.type === 'libs' && (
                <Popover title="依赖管理" wide close={close}>
                    <Dependencies code={code} update={update} listResources={props.listResources} close={close} />
                </Popover>
            )}
            {popup?.type === 'docs' && (
                <Popover title="接口文档" close={close}>
                    <Guide />
                </Popover>
            )}
            {popup?.type === 'data' && (
                <Dialog
                    title="数据源"
                    mask
                    centered
                    showClose
                    width="min(430px, 96vw)"
                    height="min(700px, 90dvh)"
                    onClose={() => {
                        close();
                        props.refresh();
                    }}
                >
                    <DataConfig controller={props.controller} />
                </Dialog>
            )}
        </aside>
    );
}
