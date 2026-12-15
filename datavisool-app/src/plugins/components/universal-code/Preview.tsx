/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useEffect, useRef, useState} from 'react';
import {Glyph, Tool} from './Glyph.tsx';
import type {Program} from './model.ts';
import {format, type PreviewState} from './usePreview.ts';

const icons = {tick: 'tick', db: 'db', in: 'in', out: 'out', note: 'console', error: 'warn'} as const;

function Simulator({preview: p, code}: {preview: PreviewState; code: Program}) {
    const [error, setError] = useState('');
    const action = p.action;
    if (!action) return <div className="empty">请先在蓝图接口中添加输入动作</div>;
    const text = p.params[action.id] ?? (action.id === 'action_period' ? '{\n  "days": 7\n}' : '{}');
    return (
        <form
            className="uc-sim"
            onSubmit={(event) => {
                event.preventDefault();
                try {
                    const payload = JSON.parse(text);
                    p.trigger(payload);
                    setError('');
                } catch {
                    setError('请输入有效的 JSON');
                }
            }}
        >
            <div className="simFields">
                <label>
                    输入动作
                    <select
                        aria-label="模拟输入动作"
                        value={action.id}
                        onChange={(e) => {
                            p.setActionId(e.target.value);
                            setError('');
                        }}
                    >
                        {code.actions.map((item) => (
                            <option key={item.id} value={item.id}>
                                {item.name}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    传入参数 <span>JSON</span>
                    <textarea
                        aria-label="传入参数"
                        value={text}
                        spellCheck={false}
                        onChange={(e) => {
                            p.setParams({...p.params, [action.id]: e.target.value});
                            setError('');
                        }}
                    />
                </label>
            </div>
            <div className="simFoot">
                {error ? <span role="alert">{error}</span> : <span>仅在预览中触发，不会发送到项目蓝图</span>}
                <button className="btn primary" type="submit" disabled={p.status !== '运行中'}>
                    <Glyph name="play" />
                    触发动作
                </button>
            </div>
        </form>
    );
}

function DataView({value}: {value: unknown}) {
    if (value === undefined) return <div className="empty">请在数据源中测试或保存数据</div>;
    if (
        !Array.isArray(value) ||
        !value.length ||
        !value.slice(0, 100).every((v) => v && typeof v === 'object' && !Array.isArray(v))
    )
        return <pre className="json">{format(value, true)}</pre>;
    const rows = value.slice(0, 100);
    const fields = [...new Set(rows.flatMap((row) => Object.keys(row)))].slice(0, 30);
    return (
        <table>
            {(value.length > 100 || rows.some((r) => Object.keys(r).some((k) => !fields.includes(k)))) && (
                <caption>最多预览前 100 行、30 列</caption>
            )}
            <thead>
                <tr>
                    <th>序号</th>
                    {fields.map((k) => (
                        <th key={k}>{k}</th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {rows.map((row, i) => (
                    <tr key={i}>
                        <td>{i + 1}</td>
                        {fields.map((k) => (
                            <td key={k}>{format(row[k])}</td>
                        ))}
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

function Console({
    preview: p,
    code,
    value,
    onResize,
}: {
    preview: PreviewState;
    code: Program;
    value: unknown;
    onResize: React.PointerEventHandler;
}) {
    const list = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (list.current) list.current.scrollTop = list.current.scrollHeight;
    }, [p.entries, p.tab, p.folded]);
    const testing = p.tab === 'sim' && !!p.action;
    return (
        <div className={'console' + (p.folded ? ' folded' : '') + (testing ? ' testing' : '')}>
            <div className="uc-ySizer" role="separator" aria-label="调节控制台高度" onPointerDown={onResize} />
            <div className="uc-ctabs tabs toolbar">
                <button
                    type="button"
                    className={'tab ' + (p.tab === 'log' ? 'active' : '')}
                    onClick={() => p.select('log')}
                >
                    <Glyph name="console" />
                    控制台
                </button>
                <button
                    type="button"
                    className={'tab ' + (p.tab === 'data' ? 'active' : '')}
                    onClick={() => p.select('data')}
                >
                    当前数据
                </button>
                <div className="space" />
                <button
                    type="button"
                    className={'testAction' + (testing ? ' showing' : '')}
                    onClick={() => (testing ? p.select('log') : p.simulate())}
                    disabled={!code.actions.length}
                    title={code.actions.length ? '模拟蓝图输入' : '请先添加输入动作'}
                >
                    <Glyph name={testing ? 'x' : 'bolt'} />
                    {testing ? '退出模拟' : '模拟触发'}
                </button>
                {p.tab === 'log' && <Tool name="trash" title="清空控制台" onClick={p.clear} />}
                <Tool
                    name="down"
                    className="uc-foldConsole"
                    title={p.folded ? '展开控制台' : '收起控制台'}
                    onClick={() => p.setFolded(!p.folded)}
                />
            </div>
            {!p.folded &&
                (testing ? (
                    <Simulator preview={p} code={code} />
                ) : p.tab === 'data' ? (
                    <div className="uc-table">
                        <DataView value={value} />
                    </div>
                ) : (
                    <div ref={list} className="uc-log" role="log">
                        {!p.entries.length && <div className="empty">暂无运行记录</div>}
                        {p.entries.map((e) => (
                            <div className="line" key={e.id} title={e.name + ' ' + (e.detail ?? '')}>
                                <time>{e.time}</time>
                                <span className={'sign ' + e.kind}>
                                    <Glyph name={icons[e.kind]} />
                                    {e.kind === 'in' ? '输入' : e.kind === 'out' ? '输出' : ''}
                                </span>
                                <span className="msg">{e.name}</span>
                                {e.detail && <code>{e.detail}</code>}
                            </div>
                        ))}
                    </div>
                ))}
        </div>
    );
}

interface PreviewProps {
    preview: PreviewState;
    code: Program;
    value: unknown;
    example?: () => void;
    expand: React.ReactNode;
    onResize: React.PointerEventHandler;
}
export function Preview({preview: p, code, value, example, expand, onResize}: PreviewProps) {
    return (
        <div className="uc-result">
            <div className="toolbar">
                <Glyph name="monitor" />
                <h2>组件预览</h2>
                <span className={'uc-live ' + (p.status === '运行中' ? '' : 'pause')}>
                    <b />
                    {p.status}
                </span>
                <span className="space" />
                <Tool name="stop" title="停止预览" disabled={!p.started} onClick={p.stop} />
                <Tool name="reload" title="重新运行" onClick={() => p.run()} />
                <span className="vr" />
                {expand}
            </div>
            <div className="uc-stage">
                <div className="sandbox" ref={p.host} />
                {p.error ? (
                    <div className="previewError" role="alert">
                        {p.error}
                    </div>
                ) : (
                    !p.started && (
                        <div className="stopped">
                            <Glyph name="monitor" />
                            {example ? '从空白组件开始，或试用示例' : '点击「运行预览」查看效果'}
                            {example && (
                                <button className="btn" onClick={example}>
                                    载入销售趋势示例
                                </button>
                            )}
                        </div>
                    )
                )}
            </div>
            <Console preview={p} code={code} value={value} onResize={onResize} />
        </div>
    );
}
