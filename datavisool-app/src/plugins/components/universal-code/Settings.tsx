/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useEffect, useRef, useState} from 'react';
import {IconTrash} from '@datavisool/icons';
import {Button} from '@datavisool/ui';
import type {DynamicScriptResource, DynamicScriptsService} from '@datavisool/sdk/plugin/contracts/dynamicScripts';
import {builtins, type Dependency, type Program, validate} from './model.ts';

interface Props {
    code: Program;
    update(patch: Partial<Program>): void;
    listResources?: DynamicScriptsService['listResources'];
}

function Remove({title, onClick}: {title: string; onClick(): void}) {
    return (
        <button type="button" className="uc-remove" aria-label={title} title={title} onClick={onClick}>
            <IconTrash size={15} />
        </button>
    );
}

export function Dependencies({code, update, listResources, close}: Props & {close(): void}) {
    const [items, set] = useState(code.dependencies);
    const [validation, setValidation] = useState('');
    const [resources, setResources] = useState<readonly DynamicScriptResource[]>([]);
    const [error, setError] = useState('');
    const [reading, setReading] = useState(false);
    const file = useRef<HTMLInputElement>(null);
    const request = useRef<AbortController>();
    useEffect(() => {
        const controller = new AbortController();
        request.current = controller;
        listResources?.(controller.signal)
            .then((result) => {
                if (!controller.signal.aborted) setResources(result);
            })
            .catch(() => {
                if (!controller.signal.aborted) setError('读取动态脚本失败');
            });
        return () => controller.abort();
    }, [listResources]);

    const remove = (index: number) => set(items.filter((_, i) => i !== index));
    const edit = (index: number, patch: Partial<Dependency>) =>
        set(items.map((item, i) => (i === index ? {...item, ...patch} : item)));
    async function addFile(selected: File | DynamicScriptResource) {
        const signal = request.current?.signal;
        if (!signal || signal.aborted) return;
        setReading(true);
        setError('');
        try {
            const local = selected instanceof File;
            const script = local ? await selected.text() : await selected.readText?.(signal);
            if (signal.aborted) return;
            if (script !== undefined && !script.trim()) throw new Error();
            set([
                ...items,
                {
                    name: local ? selected.name.replace(/(\.min)?\.js$/i, '') : '',
                    version: '',
                    fileName: selected.name,
                    source: local ? 'file' : 'resource',
                    script,
                    url: local ? undefined : selected.url,
                },
            ]);
        } catch {
            if (!signal.aborted) setError('读取脚本失败，请选择非空的 JS 文件');
        } finally {
            if (!signal.aborted) setReading(false);
        }
    }
    return (
        <div className="uc-settings">
            <fieldset disabled={reading}>
                <strong>内置库</strong>
                {Object.entries(builtins).map(([name, version]) => {
                    const index = items.findIndex((item) => item.source === 'builtin' && item.name === name);
                    return (
                        <label className="uc-library" key={name}>
                            <input
                                type="checkbox"
                                checked={index >= 0}
                                onChange={() =>
                                    index >= 0 ? remove(index) : set([...items, {name, version, source: 'builtin'}])
                                }
                            />
                            {name === 'echarts' ? 'ECharts' : name} <small>{version}</small>
                            <code>ctx.libs.{name}</code>
                        </label>
                    );
                })}
                <section>
                    <strong>外部脚本</strong>
                    <p>使用导出全局变量的 JS 文件。按添加顺序加载，在线地址请指定版本并允许跨域访问。</p>
                    <div className="uc-row uc-add">
                        <Button
                            type="default"
                            onClick={() => set([...items, {source: 'url', url: '', name: '', version: ''}])}
                        >
                            添加在线库
                        </Button>
                        <Button type="default" onClick={() => file.current?.click()}>
                            {reading ? '读取中…' : '本地上传'}
                        </Button>
                        <input
                            hidden
                            type="file"
                            ref={file}
                            accept=".js,text/javascript,application/javascript"
                            onChange={(e) => {
                                const selected = e.target.files?.[0];
                                if (selected) void addFile(selected);
                                e.target.value = '';
                            }}
                        />
                    </div>
                    {resources.length > 0 && (
                        <select
                            aria-label="选择动态脚本"
                            value=""
                            onChange={(e) => {
                                const resource = resources[Number(e.target.value)];
                                if (resource && e.target.value) void addFile(resource);
                            }}
                        >
                            <option value="">从动态脚本中选择</option>
                            {resources.map((item, i) => (
                                <option key={i} value={i}>
                                    {item.name || item.url}
                                </option>
                            ))}
                        </select>
                    )}
                    {error && <div role="alert">{error}</div>}
                </section>
                {items.map((item, i) =>
                    item.source === 'builtin' ? null : (
                        <section key={i}>
                            <div className="uc-row">
                                <strong>{item.fileName || '在线脚本'}</strong>
                                <Remove
                                    title={'移除脚本 ' + (item.name || item.fileName || i + 1)}
                                    onClick={() => remove(i)}
                                />
                            </div>
                            {item.source === 'url' && (
                                <input
                                    placeholder="https://…"
                                    aria-label="脚本地址"
                                    value={item.url}
                                    onChange={(e) => edit(i, {url: e.target.value})}
                                />
                            )}
                            <div className="uc-row">
                                <input
                                    placeholder="全局变量名"
                                    aria-label="全局变量名"
                                    value={item.name}
                                    onChange={(e) => edit(i, {name: e.target.value})}
                                />
                                <input
                                    placeholder="版本"
                                    aria-label="版本"
                                    value={item.version}
                                    onChange={(e) => edit(i, {version: e.target.value})}
                                />
                            </div>
                            {item.name && <code>ctx.libs.{item.name}</code>}
                        </section>
                    )
                )}
            </fieldset>
            {validation && <div role="alert">{validation}</div>}
            <div className="foot">
                <button className="btn" onClick={close}>
                    取消
                </button>
                <button
                    className="btn primary"
                    disabled={reading}
                    onClick={() => {
                        try {
                            validate({...code, dependencies: items});
                            update({dependencies: items});
                            close();
                        } catch (error) {
                            setValidation(error instanceof Error ? error.message : String(error));
                        }
                    }}
                >
                    确定
                </button>
            </div>
        </div>
    );
}
