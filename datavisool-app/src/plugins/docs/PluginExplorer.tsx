/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {useLayoutEffect, useMemo, useRef, useState, type RefObject} from 'react';
import Select from 'antd/es/select';
import {IconArrowLeft, IconArrowRight, IconChevronDown, IconMinus, IconPlus, IconSearch, IconTarget} from '@datavisool/icons';
import type {RouterService} from '@datavisool/sdk/plugin/contracts/router';
import {indexPluginRelations, relationKinds, relationLabels, visiblePluginGraph, type DocPlugin, type GraphNode, type Side} from './pluginGraph';
import {PluginGraphLines} from './PluginGraphLines';
import {usePluginCanvas} from './usePluginCanvas';
import './plugin-explorer.css';

const pageSize = 5;
const initialLimits = {dependents: pageSize, dependencies: pageSize};
const sideTitles = {dependents: '依赖它的插件', dependencies: '它依赖的插件'} as const;
type Translate = (source: string) => string;

function PluginBranch({node, side, toggle, translate}: {
    node: GraphNode; side: Side; toggle: (node: GraphNode, button: HTMLButtonElement) => void; translate: Translate;
}) {
    const {plugin} = node.entry;
    const open = node.children.length > 0;
    const expandable = !node.cycle && node.entry[side].length > 0;
    const action = translate(open ? '收起分支' : '展开分支');
    const description = open ? node.children.map(child => child.entry.plugin.id).join(', ') : undefined;
    const terminal = node.cycle ? '循环依赖 · 当前路径已出现' : side === 'dependents' ? '无更多依赖方' : '无下层依赖';
    const missing = side === 'dependencies' && !node.cycle ? plugin.dependencies.filter(d => !d.provider).map(d => d.service) : [];
    return <div className="dv-plugin-branch">
        <button type="button" className="dv-plugin-neighbor" data-node-key={node.key} data-plugin-id={plugin.id}
            aria-expanded={expandable ? open : undefined} aria-description={description} disabled={!expandable}
            title={expandable ? [action, description].filter(Boolean).join('\n') : translate(terminal)}
            onClick={event => toggle(node, event.currentTarget)}>
            <span className="dv-plugin-node-head"><span className="dv-plugin-id">{plugin.id}</span>
                {expandable && (open ? <IconMinus size={15}/> : <IconPlus size={15}/>)}
            </span>
            <span className="dv-plugin-name">{plugin.name}</span>
            {relationKinds.map(kind => {
                const services = node.services.filter(d => d.kind === kind);
                return services.length > 0 && <small key={kind} data-kind={kind}>
                    {kind !== 'required' && <span>{translate(relationLabels[kind])} · </span>}
                    {services.map(d => d.service).join(' · ')}
                </small>;
            })}
            {!expandable && <small>{translate(terminal)}</small>}
            {(open || !expandable) && missing.length > 0 && <small>{translate('未装配的可选能力')} · {missing.join(' · ')}</small>}
        </button>
        {open && <div className="dv-plugin-branches">
            {node.children.map(child => <PluginBranch key={child.key} node={child} side={side} toggle={toggle} translate={translate}/>)}
        </div>}
    </div>;
}

function PluginGraph({current, plugins, Link, translate, focusRef}: {
    current: DocPlugin; plugins: DocPlugin[];
    Link: RouterService['Link']; translate: Translate; focusRef: RefObject<HTMLDivElement>;
}) {
    const index = useMemo(() => indexPluginRelations(plugins), [plugins]);
    const [limits, setLimits] = useState(initialLimits);
    const [expanded, setExpanded] = useState(() => new Set<string>());
    const [highlight, setHighlight] = useState<string>();
    const graph = useMemo(() => visiblePluginGraph(index, current.id, limits, expanded), [index, current.id, limits, expanded]);
    const canvas = usePluginCanvas(graph, focusRef);

    function toggle(node: GraphNode, button: HTMLButtonElement) {
        canvas.keepInPlace(button);
        setExpanded(previous => {
            if (!previous.has(node.key)) return new Set([...previous, node.key]);
            return new Set([...previous].filter(key => key !== node.key && !key.startsWith(node.key + '/')));
        });
    }

    function branches(side: Side) {
        const count = graph.root.entry[side].length;
        return <section className="dv-plugin-branches" data-side={side} aria-label={translate(sideTitles[side])}>
            {graph[side].map(node => <PluginBranch key={node.key} node={node} side={side} toggle={toggle} translate={translate}/>)}
            {!count && <p className="dv-plugin-empty">{translate(side === 'dependents' ? '没有插件直接依赖它' : '没有直接依赖的插件')}</p>}
            {limits[side] < count && <button type="button" className="dv-plugin-more"
                onClick={event => {
                    canvas.keepInPlace(event.currentTarget);
                    setLimits(old => ({...old, [side]: old[side] + pageSize}));
                }}>
                <IconChevronDown size={14}/>{translate('再显示 {count} 个插件').replace('{count}', String(Math.min(pageSize, count - limits[side])))}
            </button>}
        </section>;
    }

    function highlightNode(target: Element) {
        setHighlight(target.closest<HTMLElement>('[data-node-key]')?.dataset.nodeKey);
    }

    const missing = current.dependencies.filter(d => !d.provider);
    return <section className="dv-plugin-graph" aria-labelledby="dv-plugin-graph-title">
        <header className="dv-plugin-graph-head">
            <h2 id="dv-plugin-graph-title">{translate('插件依赖图')}</h2>
            <div className="dv-plugin-legend">
                {relationKinds.map(kind => <span key={kind}><i data-kind={kind}/>{translate(relationLabels[kind])}</span>)}
            </div>
            {(expanded.size > 0 || limits !== initialLimits) && <button type="button" className="dv-plugin-reset" onClick={() => {
                setExpanded(new Set());
                setLimits(initialLimits);
                setHighlight(undefined);
                canvas.reset();
                focusRef.current?.focus({preventScroll: true});
            }}>{translate('恢复初始图')}</button>}
        </header>
        <div className="dv-plugin-canvas-bar">
            <span className="dv-plugin-side-label"><IconArrowLeft size={14}/>{translate(sideTitles.dependents)}
                <span>{graph.root.entry.dependents.length}</span></span>
            <div className="dv-plugin-canvas-tools" role="group" aria-label={translate('画布操作')}>
                <button type="button" aria-label={translate('缩小画布')} title={translate('缩小画布')} disabled={!canvas.canZoomOut}
                    onClick={() => canvas.changeZoom(-1)}><IconMinus size={15}/></button>
                <span aria-live="polite">{Math.round(canvas.zoom * 100)}%</span>
                <button type="button" aria-label={translate('放大画布')} title={translate('放大画布')} disabled={!canvas.canZoomIn}
                    onClick={() => canvas.changeZoom(1)}><IconPlus size={15}/></button>
                <button type="button" aria-label={translate('定位当前插件')} title={translate('定位当前插件')}
                    onClick={canvas.center}><IconTarget size={16}/></button>
            </div>
            <span className="dv-plugin-side-label">{translate(sideTitles.dependencies)}
                <span>{graph.root.entry.dependencies.length}</span><IconArrowRight size={14}/></span>
        </div>
        <div className="dv-plugin-viewport" ref={canvas.viewport} role="group" aria-label={translate('插件依赖画布')} tabIndex={0}
            onPointerDown={canvas.onPointerDown} onPointerMove={canvas.onPointerMove} onLostPointerCapture={canvas.onLostPointerCapture}>
            <div className="dv-plugin-world" ref={canvas.world}>
                <div className="dv-plugin-map" ref={canvas.stage} style={{transform: `scale(${canvas.zoom})`}}
                    onPointerOver={event => highlightNode(event.target as Element)} onPointerLeave={() => setHighlight(undefined)}
                    onFocus={event => highlightNode(event.target)} onBlur={() => setHighlight(undefined)}>
                    <PluginGraphLines edges={graph.edges} highlight={highlight} translate={translate} zoom={canvas.zoom}/>
                    {branches('dependents')}
                    <div className="dv-plugin-focus" role="region" aria-label={translate('当前插件')}
                        ref={focusRef} tabIndex={-1} data-node-key={graph.root.key} data-plugin-id={current.id}>
                        <small className="dv-plugin-focus-label">{translate('当前插件')}</small>
                        <strong className="dv-plugin-id">{current.id}</strong>
                        <span className="dv-plugin-name">{current.name}</span>
                        <small>v{current.version}</small>
                    </div>
                    {branches('dependencies')}
                </div>
            </div>
        </div>
        <footer className="dv-plugin-graph-foot">
            <div className="dv-plugin-foot-head">
                <h3 id="dv-plugin-capabilities-title">{translate('提供的能力')}</h3>
                {current.docPath && <Link to={current.docPath}>{translate('查看插件文档')} <IconArrowRight size={14}/></Link>}
            </div>
            {current.provides.length > 0 ? (
                <table className="dv-plugin-capabilities" aria-labelledby="dv-plugin-capabilities-title">
                    <thead>
                        <tr><th scope="col">{translate('能力标识')}</th><th scope="col">{translate('能力说明')}</th></tr>
                    </thead>
                    <tbody>
                        {current.provides.map(({id, description}) => <tr key={id}>
                            <th scope="row"><code>{id}</code></th>
                            <td>{description ?? translate('暂无能力说明')}</td>
                        </tr>)}
                    </tbody>
                </table>
            ) : <p className="dv-plugin-empty">{translate('该插件未对外提供能力。')}</p>}
            {missing.length > 0 && <div className="dv-plugin-unavailable"><span>{translate('未装配的可选能力')}</span>
                {missing.map(d => <code key={d.service}>{d.service} · {translate(relationLabels[d.kind])}</code>)}
            </div>}
        </footer>
    </section>;
}

export default function PluginExplorer({plugins, path, search, router, translate}: {
    plugins: DocPlugin[]; path: string; search: string; router: Pick<RouterService, 'Link' | 'navigate'>; translate: Translate;
}) {
    const requested = new URLSearchParams(search).get('plugin');
    const current = requested ? plugins.find(p => p.id === requested) : plugins.find(p => p.id === 'project-loading') ?? plugins[0];
    const focusRef = useRef<HTMLDivElement>(null);
    const lastId = useRef(current?.id);
    useLayoutEffect(() => {
        if (current?.id !== lastId.current && document.activeElement === document.body && focusRef.current) {
            focusRef.current.focus({preventScroll: true});
            focusRef.current.scrollIntoView({block: 'nearest'});
        }
        lastId.current = current?.id;
    }, [current?.id]);
    const options = useMemo(() => plugins.map(plugin => ({
        value: plugin.id, label: plugin.name === plugin.id ? plugin.id : plugin.id + ' · ' + plugin.name,
        keywords: [plugin.id, plugin.name, ...plugin.provides.map(capability => capability.id)].join(' ').toLowerCase(),
    })), [plugins]);
    function target(id: string) {
        const next = new URLSearchParams(search);
        next.set('plugin', id);
        return path + '?' + next.toString();
    }
    return <div className="dv-plugin-explorer">
        <div className="dv-plugin-select-label">
            <label htmlFor="dv-plugin-picker">{translate('选择插件')}</label>
            <span>{translate('{count} 个内置插件').replace('{count}', String(plugins.length))}</span>
        </div>
        <Select id="dv-plugin-picker" className="dv-plugin-select" classNames={{popup: {root: 'dv-plugin-options'}}}
            prefix={<IconSearch size={17}/>} getPopupContainer={trigger => trigger.parentElement!}
            value={current?.id} options={options} virtual={false} placeholder={translate('输入插件 ID、名称或能力')}
            showSearch={{filterOption: (query, option) => query.trim().toLowerCase().split(/\s+/).every(term => option?.keywords.includes(term))}}
            notFoundContent={<span role="status">{translate('没有匹配的插件，试试其他关键词。')}</span>}
            onChange={id => { if (id !== current?.id) void router.navigate(target(id)); }}/>
        {current ? <PluginGraph key={current.id} current={current} plugins={plugins} Link={router.Link} translate={translate} focusRef={focusRef}/>
            : <p role="status" className="dv-plugin-empty">{translate(plugins.length ? '未找到这个插件，请重新选择。' : '当前没有装配插件。')}</p>}
    </div>;
}
