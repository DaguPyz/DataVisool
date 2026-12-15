/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useCallback, useLayoutEffect, useRef, useState} from 'react';
import {isEqual} from 'lodash';
import {mountSandbox} from './mountSandbox.ts';
import {type Program} from './model.ts';
import type {Port} from './portCode.ts';

type Kind = 'tick' | 'db' | 'in' | 'out' | 'note' | 'error';
type Entry = {id: number; time: string; kind: Kind; name: string; detail?: string};
type Tab = 'log' | 'data' | 'sim';
type Snapshot = {code: Program; value: unknown};
const stamp = new Intl.DateTimeFormat('zh-CN', {hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false});
const describe = (value: unknown) =>
    Array.isArray(value) ? value.length + ' 条' : value === undefined ? '暂无数据' : '1 条';

export function format(value: unknown, pretty = false) {
    if (value === undefined) return '';
    try {
        const text = typeof value === 'string' && !pretty ? value : JSON.stringify(value, null, pretty ? 2 : 0);
        const max = pretty ? 100000 : 4096;
        return text.length > max ? text.slice(0, max) + '…' : text;
    } catch {
        return '[无法序列化]';
    }
}

export function usePreview(code: Program, value: unknown) {
    const host = useRef<HTMLDivElement>(null);
    const frame = useRef<ReturnType<typeof mountSandbox>>();
    const [snapshot, setSnapshot] = useState<Snapshot>();
    const [entries, setEntries] = useState<Entry[]>([]);
    const [error, setError] = useState('');
    const [ready, setReady] = useState(false);
    const [tab, setTab] = useState<Tab>('log');
    const [folded, setFolded] = useState(false);
    const [actionId, setActionId] = useState('');
    const [params, setParams] = useState<Record<string, string>>({});
    const sequence = useRef(0);
    const current = snapshot && isEqual(snapshot.code, code);
    const lastValue = useRef<unknown>();
    const log = useCallback((kind: Kind, name: string, detail?: string) => {
        const entry = {id: ++sequence.current, time: stamp.format(Date.now()), kind, name, detail};
        setEntries((list) => [...list.slice(-199), entry]);
    }, []);
    const select = useCallback((tab: Tab) => {
        setTab(tab);
        setFolded(false);
    }, []);
    const run = (next = code, data = value) => {
        setReady(false);
        setError('');
        setSnapshot({code: next, value: data});
    };
    const stop = () => {
        setSnapshot(undefined);
        setError('');
        setReady(false);
        select('log');
    };
    useLayoutEffect(() => {
        if (!snapshot || !host.current) return;
        const {code, value} = snapshot;
        lastValue.current = value;
        let failed = false;
        const instance = mountSandbox(
            host.current,
            code,
            value,
            (id, data) => {
                const event = code.events.find((item) => item.id === id);
                if (event) log('out', event.name, format(data));
            },
            (message) => {
                failed = true;
                setError(message);
                log('error', message);
                select('log');
            },
            {
                ready() {
                    if (failed) return;
                    if (value !== undefined) log('db', '已读取组件数据', describe(value));
                    log('tick', '组件渲染完成');
                    setReady(true);
                },
                log(message) {
                    log('note', message);
                },
            }
        );
        frame.current = instance;
        return () => {
            instance.destroy();
            frame.current = undefined;
        };
    }, [snapshot, log, select]);

    useLayoutEffect(() => {
        if (!snapshot || !frame.current || isEqual(lastValue.current, value)) return;
        lastValue.current = value;
        frame.current.changeData(value);
        log('db', '组件数据已更新', describe(value));
    }, [snapshot, value, log]);

    const action = code.actions.find((p) => p.id === actionId) ?? code.actions[0];
    const simulate = (port?: Port) => {
        if (!current || !ready || error) run();
        setActionId(port?.id ?? action?.id ?? '');
        select('sim');
    };
    const trigger = (payload: unknown) => {
        if (!action || !frame.current || !ready || !current || error) return;
        select('log');
        log('in', action.name, format(payload));
        frame.current.runAction(action.id, payload);
    };
    const status = error ? '运行错误' : !snapshot ? '未运行' : !current ? '待更新' : ready ? '运行中' : '加载中';
    return {
        host,
        run,
        stop,
        simulate,
        trigger,
        action,
        setActionId,
        params,
        setParams,
        error,
        status,
        started: !!snapshot,
        entries,
        tab,
        select,
        folded,
        setFolded,
        clear: () => setEntries([]),
    };
}

export type PreviewState = ReturnType<typeof usePreview>;
