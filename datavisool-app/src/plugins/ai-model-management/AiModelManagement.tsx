/* Licensed under the DataVisool License. */
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {useEffect, useState, useRef, type ReactNode} from 'react';
import {IconBrain, IconCopyDocument, IconEllipsis, IconPlus, IconSearch, IconX} from '@datavisool/icons';
import type {AgentModel} from '@datavisool/sdk/plugin/contracts/agent';
import {getAiDrivenProviderModelProviders, getAiModelPageList, getAvailableModels, type IAiModel, type IAiDrivenProviderModelsProvider} from '@/api/AiModelApi.ts';
import type {WorkbenchPageServices} from '@/shared/workbench/pageServices.ts';
import {getAiModelProviderMeta, getAiModelProviderOptions, normalizeAiModelProviderId} from '@/util/ai-model-provider/AiModelProviderRegistry.ts';
import styles from './AiModelManagement.module.less';
import openAiIcon from "./assets/providers/openai.svg";
import qwenIcon from "./assets/providers/qwen.svg";
import kimiIcon from "./assets/providers/kimi.svg";
import glmIcon from "./assets/providers/glm.svg";
import miniMaxIcon from "./assets/providers/minimax.svg";
import doubaoIcon from "./assets/providers/doubao.svg";
import hunyuanIcon from "./assets/providers/hunyuan.svg";
import geminiIcon from "./assets/providers/gemini.svg";
import grokIcon from "./assets/providers/grok.svg";
import deepSeekIcon from "./assets/providers/deepseek.svg";
import mimoIcon from "./assets/providers/mimo.svg";
import anthropicIcon from "./assets/providers/anthropic.svg";
import ollamaIcon from "./assets/providers/ollama.svg";

const providerIconMap: Partial<Record<ReturnType<typeof normalizeAiModelProviderId>, string>> = {
    openai: openAiIcon,
    qwen: qwenIcon,
    kimi: kimiIcon,
    glm: glmIcon,
    minimax: miniMaxIcon,
    doubao: doubaoIcon,
    hunyuan: hunyuanIcon,
    gemini: geminiIcon,
    grok: grokIcon,
    deepseek: deepSeekIcon,
    mimo: mimoIcon,
    anthropic: anthropicIcon,
    ollama: ollamaIcon,
};

const icon = (provider?: string) => {
    const src = providerIconMap[normalizeAiModelProviderId(provider)];
    return <span className={styles.icon}>{src ? <img alt="" src={src}/> : <IconBrain size={20}/>}</span>;
};

function Menu({children}: {children: ReactNode}) {
    const t = useDataVisoolUITranslate();
    return <details onBlur={e => {if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;}}>
        <summary aria-label={t('更多操作')}><IconEllipsis size={18}/></summary>
        <div onClick={e => e.currentTarget.parentElement!.removeAttribute('open')}>{children}</div>
    </details>;
}
const connection = (provider: string): IAiModel => {
    const meta = getAiModelProviderMeta(provider);
    return {provider, name: meta.label, baseUrl: meta.defaultBaseUrl, enabled: 1, variants: []};
};
const capabilities = {streaming: '流式输出', tools: '工具调用', vision: '图片输入', reasoning: '推理', structured: '结构化输出'};
const capabilityKeys = Object.keys(capabilities) as (keyof typeof capabilities)[];
const variantFields: (keyof AgentModel)[] = ['displayName', 'enabled', 'contextWindow', 'maxTokens', 'temperature', ...capabilityKeys];

function ModelIdField({services, connectionId, value, onChange}: {
    services: WorkbenchPageServices;
    connectionId: string;
    value: string;
    onChange: (id: string) => void;
}) {
    const t = useDataVisoolUITranslate();
    const [listing, setListing] = useState<{ids: string[], error?: string}>();
    const choices = listing?.ids;
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        const {signal} = controller;
        setListing(undefined);
        // 后端最多等待 25 秒，给前后端之间的请求和响应留出时间。
        const timer = window.setTimeout(() => {
            controller.abort();
            setListing({ids: [], error: '获取型号列表超时'});
        }, 30_000);
        void getAvailableModels(services, connectionId, signal).catch(() => ({ids: [], error: '获取型号列表失败'})).then(result => {
            window.clearTimeout(timer);
            if (!signal.aborted) setListing(result);
        });
        return () => { window.clearTimeout(timer); controller.abort(); };
    }, [services, connectionId, attempt]);

    return <>
        <label>{t('模型 ID')}<input required maxLength={255} autoComplete="off" value={value}
            list={choices?.length ? 'available-models' : undefined} aria-describedby="model-list-status"
            placeholder={t(choices?.length ? '选择或输入模型 ID' : '输入模型 ID')}
            onChange={event => onChange(event.target.value)}/></label>
        <datalist id="available-models">{choices?.map(id => <option key={id} value={id}/>)}</datalist>
        <div className={styles.modelListStatus}>
            <span id="model-list-status" role="status">{!listing ? t('正在获取型号列表…')
                : listing.error ? t(listing.error) + t('，可手动输入模型 ID')
                : !listing.ids.length ? t('厂商未返回型号，可手动输入模型 ID')
                : t('当前连接可选型号') + ' · ' + listing.ids.length}</span>
            {listing && <button type="button" onClick={() => setAttempt(n => n + 1)}>{t('重新获取')}</button>}
        </div>
    </>;
}

export default function AiModelManagement({services}: {services: WorkbenchPageServices}) {
    const t = useDataVisoolUITranslate();
    const [rows, setRows] = useState<IAiModel[]>([]);
    const [catalog, setCatalog] = useState<IAiDrivenProviderModelsProvider[]>([]);
    const [selected, select] = useState<string>();
    const [search, setSearch] = useState('');
    const [draft, edit] = useState<IAiModel>();
    const [variant, configure] = useState<AgentModel>();
    const [original, setOriginal] = useState('');
    const [busy, setBusy] = useState('');
    const requestId = useRef(0);
    const legacy = rows.some(row => !Array.isArray(row.variants));
    const matches = rows.filter(row => [row.name, row.provider, row.providerLabel, ...row.variants?.flatMap(v =>
        [v.modelId, v.displayName]) ?? []].some(text => text?.toLowerCase().includes(search.trim().toLowerCase())));
    const active = matches.find(row => row.id === selected) ?? matches[0];
    const models = active?.variants ?? [];
    const meta = getAiModelProviderMeta(active?.provider);
    const presets = catalog.find(p => p.provider === active?.provider)?.models ?? [];
    const preset = (modelId: string): AgentModel => {
        const entry = presets.find(p => p.modelName === modelId);
        return {modelId, displayName: entry?.label ?? modelId, enabled: true,
            contextWindow: Number(entry?.contextWindowTokens ?? 32000), maxTokens: entry?.defaultMaxOutputTokens ?? undefined,
            tools: true, streaming: true, vision: entry?.supportsImageInput ?? /^gpt-4(o|\.1)/.test(modelId),
            reasoning: /^(gpt-5|deepseek|o[134])/.test(modelId), structured: active?.provider !== 'anthropic'};
    };
    const load = async () => {
        const version = ++requestId.current;
        const all: IAiModel[] = [];
        for (let current = 1; ; current++) {
            const page = await getAiModelPageList(services, {current, size: 100});
            if (!page || version !== requestId.current) return;
            all.push(...page.records.map(row => ({...row, id: String(row.id)})));
            if (all.length >= Number(page.total) || !page.records.length) break;
        }
        return all;
    };
    useEffect(() => {
        void load().then(all => { if (all) setRows(all); });
        // 预置资料仅用于填写已知型号的参数，不作为可选型号来源。
        void getAiDrivenProviderModelProviders(services, {suppressErrorMessage: true}).then(setCatalog);
        return () => { requestId.current++; };
    }, [services]);
    const close = () => { edit(undefined); configure(undefined); };
    const write = async (path: string, data: unknown, label = t('保存')) => {
        if (busy || !services.canOperate()) return;
        setBusy(label);
        try {
            const result = await services.post<boolean | string>('/api/aiModel/' + path, data);
            if (result == null) return; // 请求服务已展示错误，保留表单供重试。
            if (!result) return services.globalMessage.error(t(path === 'batchDel' ? '删除失败' : '保存失败'));
            const refreshed = await load();
            if (!refreshed) return;
            if (variant) {
                const saved = refreshed.find(row => row.id === active.id)?.variants?.find(v => v.modelId === variant.modelId);
                if (!saved || variantFields.some(key => (saved[key] ?? null) !== (variant[key] ?? null))) {
                    return services.globalMessage.error(t('未读到保存的型号配置，请检查后端版本并刷新后重试'));
                }
                services.globalMessage.success(t('保存成功'));
            }
            setRows(refreshed);
            close();
            if (path === 'create') { setSearch(''); select(String(result)); }
            if (path === 'update') select(active.id);
        } finally { setBusy(''); }
    };
    const save = (row: IAiModel) => void write(row.id ? 'update' : 'create', {
        ...row, defaultVariant: row.enabled && row.variants?.some(v => v.enabled && v.modelId === row.defaultVariant)
            ? row.defaultVariant : null, isDefault: 0,
    });
    const change = (fields: Partial<IAiModel>) => save({...active, ...fields});
    const changeModels = (variants: AgentModel[]) => change({variants});
    const editVariant = (v?: AgentModel) => { setOriginal(v?.modelId ?? ''); configure(v ?? preset('')); };
    const saveVariant = (v: AgentModel) => {
        if (models.some(m => m.modelId === v.modelId && m.modelId !== original))
            return services.globalMessage.error('当前连接已存在此型号');
        change({variants: original ? models.map(m => m.modelId === original ? v : m) : [...models, v],
            defaultVariant: original && active.defaultVariant === original ? v.modelId : active.defaultVariant});
    };
    const confirm = (title: string, content: string, action: () => void) =>
        services.globalModal.confirm({title, content, okText: '删除', okType: 'danger', onOk: () => { action(); return true; }});
    return <main className={styles.page}>
        <header><div><h2>{t('AI模型管理')}</h2><small>{t('管理当前账号的模型连接和可用型号')}</small></div>
            <button disabled={legacy || !!busy} className={styles.primary} onClick={() => edit(connection('openai'))}><IconPlus size={16}/>{t('新建连接')}</button>
        </header>
        <section className={styles.panel}>
            <aside>
                <label className={styles.search}><IconSearch size={16}/><input placeholder={t('搜索连接或型号')} value={search}
                    onChange={e => setSearch(e.target.value)}/></label>
                <div className={styles.connections}>
                    <small>{t('我的连接')}　{matches.length}</small>
                    {matches.map(row => <button key={row.id} aria-pressed={row === active} onClick={() => select(row.id)}>
                        {icon(row.provider)}<div>{row.name}<small>{row.providerLabel}{row.variants && ' · ' + row.variants.length + ' 个型号'}</small></div>
                    </button>)}
                </div>
            </aside>
            {legacy ? <p role="alert">{t('当前后端不支持型号配置，请启动新版后端后刷新页面')}</p> :
                !active ? <p>{search ? t('未找到匹配的连接或型号') : t('新建连接后即可添加型号')}</p> :
                <article>
                    <header>{icon(active.provider)}<div><h2>{active.name}</h2><small>
                        {(active.providerFamily === 'responses' || !active.providerFamily && ['openai','grok'].includes(active.provider || '')) ? 'Responses API' : active.provider === 'anthropic' ? 'Messages API' : 'Chat Completions'}
                    </small></div>
                        <label>{active.enabled ? t('已启用') : t('已停用')}<input type="checkbox" role="switch" checked={!!active.enabled}
                            onChange={e => change({enabled: Number(e.target.checked)})}/></label>
                        <Menu>
                            <button onClick={() => edit({...active, name: active.name + '（复制）', id: undefined, hasApiKey: false,
                                defaultVariant: undefined, configRevision: undefined})}>{t('复制连接')}</button>
                            <button onClick={() => confirm(t('删除连接'), '将同时移除该连接下的 ' + models.length + ' 个型号。',
                                () => void write('batchDel', [active.id]))}>{t('删除连接')}</button>
                        </Menu>
                    </header>
                    <header><h3>{t('连接信息')}</h3><button onClick={() => edit(active)}>{t('编辑连接')}</button></header>
                    <dl>
                        <dt>{t('提供商')}</dt><dd>{active.providerLabel}</dd>
                        <dt>{t('接入地址')}</dt><dd>{active.baseUrl || meta.defaultBaseUrl}
                            <button title={t('复制地址')} onClick={() => void navigator.clipboard.writeText(active.baseUrl || meta.defaultBaseUrl)
                                .then(() => services.globalMessage.success('已复制')).catch(() => services.globalMessage.error('复制失败'))}>
                                <IconCopyDocument size={14}/></button></dd>
                        <dt>API Key</dt><dd>{active.hasApiKey ? '••••••••••••••　已保存' : t('未设置')}</dd>
                    </dl>
                    <header><h3>{t('模型型号')}　{models.length}</h3><button disabled={!!busy} onClick={() => editVariant()}><IconPlus size={15}/>{t('添加型号')}</button></header>
                    <table><thead><tr><th>{t('型号')}</th><th>{t('最近测试')}</th><th>{t('启用')}</th><th>{t('操作')}</th><th/></tr></thead>
                        <tbody>{models.map(model => <tr key={model.modelId}>
                            <td>{model.displayName}{model.modelId === active.defaultVariant && <em>☆ 默认</em>}<small>{model.modelId}</small></td>
                            <td>{model.passed == null ? t('未测试') : <span className={model.passed ? styles.pass : styles.fail}>
                                {model.passed ? t('通过') : t('失败')}　{model.elapsedMs} ms<small>{model.error}</small></span>}</td>
                            <td><input type="checkbox" role="switch" aria-label={model.displayName} checked={model.enabled}
                                onChange={() => changeModels(models.map(v => v === model ? {...v, enabled: !v.enabled} : v))}/></td>
                            <td><button disabled={!model.enabled || !active.enabled || !!busy}
                                onClick={() => void write('test?id=' + active.id + '&modelId=' + encodeURIComponent(model.modelId), {}, model.modelId)}>
                                {busy === model.modelId ? t('测试中…') : t('测试连接')}</button></td>
                            <td><Menu>
                                <button onClick={() => editVariant(model)}>{t('编辑型号')}</button>
                                <button disabled={!model.enabled || !active.enabled}
                                    onClick={() => change({defaultVariant: active.defaultVariant === model.modelId ? undefined : model.modelId})}>
                                    {active.defaultVariant === model.modelId ? t('取消默认') : t('设为默认')}</button>
                                <button onClick={() => confirm(t('删除型号'), '移除 ' + model.displayName + '？',
                                    () => changeModels(models.filter(v => v !== model)))}>{t('删除型号')}</button>
                            </Menu></td>
                        </tr>)}</tbody></table>
                </article>}
            {(draft || variant) && <div className={styles.dialog} data-variant={!!variant}>
                <form role="dialog" aria-modal="true" onInvalid={e => { if (e.target instanceof HTMLInputElement) e.target.closest('details')?.setAttribute('open', ''); }}
                      onSubmit={e => {e.preventDefault(); if (draft) save(draft); else if (variant) saveVariant(variant);}}>
                    <header><h3>{draft ? draft.id ? t('编辑连接') : t('新建连接') : original ? t('编辑型号') : t('添加型号')}</h3>
                        <button disabled={!!busy} type="button" onClick={close}><IconX size={16}/></button></header>
                    {draft && <>
                        <label>{t('提供商')}<select disabled={!!draft.id} value={draft.provider} onChange={e => edit(connection(e.target.value))}>
                            {getAiModelProviderOptions().map(o => <option key={o.value} value={o.value}>{t(o.label)}</option>)}</select></label>
                        <label>{t('连接名称')}<input required value={draft.name} onChange={e => edit({...draft, name: e.target.value})}/></label>
                        <label>{t('接入地址')}<input required type="url" value={draft.baseUrl || ''} onChange={e => edit({...draft, baseUrl: e.target.value})}/></label>
                        <label>API Key<input type="password" autoComplete="new-password" placeholder={draft.hasApiKey ? t('已保存，留空保留原密钥') : t('输入密钥')}
                            required={!draft.hasApiKey && getAiModelProviderMeta(draft.provider).apiKeyRequired} value={draft.apiKey ?? ''}
                            onChange={e => edit({...draft, apiKey: e.target.value})}/></label>
                    </>}
                    {variant && <>
                        <ModelIdField key={active.id} services={services} connectionId={active.id!} value={variant.modelId}
                            onChange={id => configure({...preset(id), enabled: variant.enabled})}/>
                        <label>{t('显示名称')}<input required value={variant.displayName} onChange={e => configure({...variant, displayName: e.target.value})}/></label>
                        <details><summary>{t('高级参数')}</summary>
                            <label>{t('上下文窗口')}<input type="number" min={1} required value={variant.contextWindow}
                                onChange={e => configure({...variant, contextWindow: Number(e.target.value)})}/></label>
                            <label>{t('最大输出 Token')}<input type="number" min={1} max={variant.contextWindow - 1} value={variant.maxTokens ?? ''}
                                onChange={e => configure({...variant, maxTokens: Number(e.target.value) || undefined})}/></label>
                            {meta.temperatureVisible !== false && <label>Temperature<input type="number" min={0} max={meta.temperatureMax ?? 2} step=".1" value={variant.temperature ?? ''}
                                onChange={e => configure({...variant, temperature: e.target.value === '' ? undefined : Number(e.target.value)})}/></label>}
                            {capabilityKeys.map(key => <label key={key}>{t(capabilities[key])}
                                <input type="checkbox" checked={variant[key]} onChange={() => configure({...variant, [key]: !variant[key]})}/></label>)}
                        </details>
                    </>}
                    <footer><button disabled={!!busy} type="button" onClick={close}>{t('取消')}</button><button type="submit" disabled={!!busy} className={styles.primary}>{t('保存')}</button></footer>
                </form>
            </div>}
        </section>
        {(draft || variant) && <div className={styles.backdrop}/>}
    </main>;
}
