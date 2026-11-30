/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {useId, useLayoutEffect, useRef, useState} from 'react';
import {relationKinds, relationLabels, type DocPluginDependency, type GraphEdge} from './pluginGraph';

type Kind = DocPluginDependency['kind'];
interface Line {
    key: string;
    from: string;
    to: string;
    parent: string;
    child: string;
    kind: Kind;
    services: string;
    d: string;
}

interface Anchor {
    left: number;
    right: number;
    y: number;
}

function edgePath(from: Anchor, to: Anchor, left: boolean, offset: number) {
    const x1 = left ? from.left : from.right;
    const x2 = left ? to.right : to.left;
    const y1 = from.y + offset;
    const y2 = to.y + offset;
    const mid = (x1 + x2) / 2;
    return `M ${x1} ${y1} C ${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`;
}

export function PluginGraphLines({edges, highlight, translate, zoom}: {
    edges: GraphEdge[]; highlight?: string; translate: (source: string) => string; zoom: number;
}) {
    const svg = useRef<SVGSVGElement>(null);
    const marker = useId();
    const [lines, setLines] = useState<Line[]>([]);
    useLayoutEffect(() => {
        const stage = svg.current?.parentElement;
        if (!stage) return;
        const nodes = stage.querySelectorAll<HTMLElement>('[data-node-key]');
        const measure = () => {
            const bounds = stage.getBoundingClientRect();
            const anchors = new Map<string, Anchor>();
            for (const node of nodes) {
                const box = node.getBoundingClientRect();
                anchors.set(node.dataset.nodeKey!, {
                    left: (box.left - bounds.left) / zoom, right: (box.right - bounds.left) / zoom,
                    y: (box.top + box.height / 2 - bounds.top) / zoom,
                });
            }
            const next: Line[] = [];
            for (const edge of edges) {
                const from = anchors.get(edge.parent.key);
                const to = anchors.get(edge.child.key);
                if (!from || !to) continue;
                const {relation} = edge;
                const kinds = [...new Set(relation.services.map(d => d.kind))];
                kinds.forEach((kind, index) => {
                    next.push({
                        key: JSON.stringify([edge.child.key, kind]),
                        from: relation.from, to: relation.to, kind,
                        parent: edge.parent.key, child: edge.child.key,
                        services: relation.services.filter(d => d.kind === kind).map(d => d.service).join(' · '),
                        d: edgePath(from, to, edge.side === 'dependents', (index - (kinds.length - 1) / 2) * 5),
                    });
                });
            }
            setLines(next);
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(stage);
        nodes.forEach(node => observer.observe(node));
        return () => observer.disconnect();
    }, [edges, zoom]);
    return <svg ref={svg} className="dv-plugin-lines" aria-hidden="true">
        <defs>{relationKinds.map(kind => <marker key={kind} id={marker + kind} markerWidth="8" markerHeight="8"
            refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse">
            <path className="dv-plugin-arrow" data-kind={kind} d="M 1 1 L 7 4 L 1 7"/>
        </marker>)}</defs>
        {lines.map(({key, from, to, parent, child, kind, services, d}) => <path key={key} className="dv-plugin-edge"
            data-from={from} data-to={to} data-parent={parent} data-child={child} data-kind={kind}
            data-highlighted={highlight === parent || highlight === child || undefined}
            d={d} markerEnd={`url(#${marker}${kind})`}>
            <title>{from} → {to} · {translate(relationLabels[kind])} · {services}</title>
        </path>)}
    </svg>;
}
