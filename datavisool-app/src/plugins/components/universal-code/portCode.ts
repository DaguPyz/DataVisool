/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {tokenizer, type Token} from 'acorn';
import type {DesignerBlueprintPort} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {Program} from './model.ts';

export type Direction = 'actions' | 'events';
export type Port = DesignerBlueprintPort;
export const portTitle = {actions: '输入动作', events: '输出事件'};
const method = {actions: 'on', events: 'emit'};

function quote(name: string) {
    return "'" + name.replaceAll('\\', '\\\\').replaceAll("'", "\\'").replaceAll('\n', '\\n').replaceAll('\r', '\\r') + "'";
}

export function snippet(kind: Direction, name: string) {
    const start = 'ctx.' + method[kind] + '(' + quote(name);
    return kind === 'actions' ? start + ', data => {\n  // 处理输入数据\n})' : start + ', data)';
}

// Match only direct calls with a literal name. Keep comments, unrelated strings and computed names intact.
function references(source: string, kind: Direction, name: string) {
    const hits: {offset: number; from: number; to: number}[] = [];
    const tokens: (Token & {value?: unknown})[] = [];
    try {
        for (const token of tokenizer(source, {ecmaVersion: 'latest'})) {
            tokens.push(token);
            if (tokens.length > 7) tokens.shift();
            if (tokens.length < 6 || ![',', ')'].includes(token.type.label)) continue;
            const [ctx, dot, fn, open, arg] = tokens.slice(-6);
            if (tokens.length === 7 && ['.', '?.'].includes(tokens[0].type.label)) continue;
            if (
                ctx.type.label === 'name' &&
                ctx.value === 'ctx' &&
                dot.type.label === '.' &&
                fn.value === method[kind] &&
                open.type.label === '(' &&
                arg.type.label === 'string' &&
                arg.value === name
            )
                hits.push({offset: ctx.start, from: arg.start, to: arg.end});
        }
    } catch {
        // A partially typed string can end the token stream. Never silently rename only part of a draft.
        return {hits, complete: false};
    }
    return {hits, complete: true};
}

export function locate(source: string, kind: Direction, name: string) {
    return references(source, kind, name).hits[0]?.offset;
}

export function editPort(code: Program, kind: Direction, current: Port | undefined, next: Port, sync: boolean) {
    let javascript = code.javascript;
    let offset: number | undefined;
    const ports = current ? code[kind].map((p) => (p.id === current.id ? next : p)) : [...code[kind], next];
    if (sync) {
        const {hits, complete} = references(javascript, kind, current?.name ?? next.name);
        if (!complete) throw new Error('请先补全 JavaScript 字符串或注释，或取消勾选同步代码。');
        offset = hits[0]?.offset;
        if (current) {
            for (const hit of hits.reverse())
                javascript = javascript.slice(0, hit.from) + quote(next.name) + javascript.slice(hit.to);
        } else if (!hits.length) {
            // Never dispatch an event on load. The author chooses when to emit it.
            javascript += javascript ? '\n\n' : '';
            if (kind === 'events') {
                let index = 1;
                while (javascript.includes('emitEvent' + index)) index++;
                javascript +=
                    '// 在事件处理代码中调用 emitEvent' + index + '(data)\nfunction emitEvent' + index + '(data) {\n  ';
            }
            offset = javascript.length;
            javascript += snippet(kind, next.name);
            if (kind === 'events') javascript += '\n}';
        }
    }
    return {code: {...code, [kind]: ports, javascript}, offset};
}
