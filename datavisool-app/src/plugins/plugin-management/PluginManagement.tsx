/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {useEffect, useReducer, useRef, useState} from 'react';
import {IconSearch, IconUpload, IconX} from '@datavisool/icons';
import {Button, Input, useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {AppPluginLoaderService, InstalledAppPlugin} from '@datavisool/sdk/plugin/contracts/appPluginLoader';
import {WorkbenchManagementHeader} from '@/shared/workbench/WorkbenchManagementHeader';
import {useWorkbenchListView} from '@/shared/workbench/useWorkbenchListView';
import workbench from '@/shared/workbench/WorkbenchManagement.module.less';
import {catalog, categoryNames, stateNames, type CatalogRow} from './catalog.ts';
import {PluginCardLogo} from './PluginCardLogo.tsx';
import styles from './PluginManagement.module.less';

const pageSize = 20;
type Operation = (work: () => Promise<unknown>) => Promise<boolean>;

function UploadButton({label, disabled, onFile, primary, className}: {
    label: string; disabled: boolean; onFile(file: File): void; primary?: boolean; className?: string;
}) {
    const input = useRef<HTMLInputElement>(null);
    return <><Button type={primary ? 'primary' : 'default'} className={className} disabled={disabled} icon={<IconUpload size={16}/>}
        onClick={() => input.current?.click()}>{label}</Button>
        <input hidden ref={input} type="file" aria-label={label} accept=".zip,application/zip" onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) onFile(file);
        }}/></>;
}

function PluginDetail({row, rows, close, loader, run, busy, notice}: {
    row: CatalogRow; rows: CatalogRow[]; close(): void; loader: AppPluginLoaderService; run: Operation; busy: boolean; notice: string;
}) {
    const tx = useDataVisoolUITranslate();
    const dialog = useRef<HTMLDialogElement>(null);
    const [confirm, setConfirm] = useState(false);
    useEffect(() => {
        const node = dialog.current!;
        node.showModal();
        return () => node.close();
    }, []);
    const {declaration, record, id} = row;
    const dependents = (field: 'requires' | 'runtimeRequires') => rows.filter(other => other.id !== id &&
        other.declaration[field]?.some(key => declaration.provides.includes(key))).map(other => other.id);
    const values = (entries: readonly string[] = []) => entries.length ? entries.join(', ') : tx('无');
    return <dialog ref={dialog} className={styles.dialog} aria-labelledby="plugin-detail-title" onCancel={close}>
        <header><div><h2 id="plugin-detail-title">{tx(row.name)}</h2><code>{id}</code></div>
            <button type="button" className={styles.close} aria-label={tx('关闭')} onClick={close}><IconX size={18}/></button></header>
        <dl>
            <dt>{tx('描述')}</dt><dd className={styles.fullDescription}>{row.description || tx('暂无描述')}</dd>
            <dt>{tx('分类')}</dt><dd>{tx(categoryNames[row.category])}</dd>
            <dt>{tx('版本')}</dt><dd>{row.version}</dd>
            <dt>{tx('启用设置')}</dt><dd>{tx(record.enabled ? '已启用' : '已停用')}</dd>
            <dt>{tx('当前运行状态')}</dt><dd>{tx(stateNames[row.state])}{row.reason && ' · ' + row.reason}</dd>
            {row.runtime && row.runtime.version !== row.version && <><dt>{tx('当前运行版本')}</dt>
                <dd>{row.runtime.version} · {tx(stateNames[row.runtime.state])}</dd></>}
            <dt>{tx('SDK 兼容范围')}</dt><dd>{record.manifest.sdk}</dd>
            <dt>{tx('首次安装时间')}</dt><dd>{record.createTime.replace('T', ' ')}</dd>
        </dl>
        <h3>{tx('能力与依赖')}</h3>
        <dl><dt>requires</dt><dd>{values(declaration.requires)}</dd>
            <dt>runtimeRequires</dt><dd>{values(declaration.runtimeRequires)}</dd>
            <dt>provides</dt><dd>{values(declaration.provides)}</dd>
            <dt>{tx('启动依赖方')}</dt><dd>{values(dependents('requires'))}</dd>
            <dt>{tx('运行时依赖方')}</dt><dd>{values(dependents('runtimeRequires'))}</dd></dl>
        {row.error && <><h3>{tx('错误信息')}</h3><pre>{row.error}</pre></>}
        {notice && <p role="alert" className={styles.error}>{notice}</p>}
        <footer>{confirm ? <>
            <p>{tx('卸载将移除此插件的安装记录和插件包。')}</p>
            <Button type="default" disabled={busy} onClick={() => setConfirm(false)}>{tx('取消')}</Button>
            <Button type="default" disabled={busy} className={styles.danger} onClick={async () => {
                if (await run(() => loader.uninstall(id))) close();
                else setConfirm(false);
            }}>{tx('确认卸载')}</Button></> : <>
            <Button type={record.enabled ? 'default' : 'primary'} disabled={busy} onClick={() => run(() => record.enabled ? loader.disable(id) : loader.enable(id))}>
                {tx(record.enabled ? '停用' : '启用')}</Button>
            {record.enabled && (['failed', 'entryError', 'inactive'].includes(row.state) || row.runtime?.version !== row.version) &&
                <Button type="default" disabled={busy} onClick={() => run(() => loader.retry(id))}>{tx('重试激活')}</Button>}
            <UploadButton label={tx('更新版本')} disabled={busy} onFile={file => run(() => loader.update(id, file))}/>
            <Button type="default" disabled={busy} className={styles.danger} onClick={() => setConfirm(true)}>{tx('卸载')}</Button></>}</footer>
    </dialog>;
}

export default function PluginManagement({loader}: {loader: AppPluginLoaderService}) {
    const tx = useDataVisoolUITranslate();
    const [view, setView] = useWorkbenchListView('datavisool-plugin-view', 'list');
    const [, changed] = useReducer(n => n + 1, 0);
    const [refresh, reload] = useReducer(n => n + 1, 0);
    const [records, setRecords] = useState<readonly InstalledAppPlugin[]>([]);
    const [loading, setLoading] = useState(true);
    const [listError, setListError] = useState('');
    const [query, setQuery] = useState('');
    const [page, setPage] = useState(1);
    const [selection, select] = useState('');
    const [busy, setBusy] = useState(false);
    const pending = useRef(false);
    const [notice, setNotice] = useState('');
    const [installedId, setInstalledId] = useState('');
    useEffect(() => {
        const off = loader.subscribeRuntime(changed);
        changed();
        return off;
    }, [loader]);
    useEffect(() => loader.subscribeInstallations(reload), [loader]);
    useEffect(() => {
        let current = true;
        setLoading(true);
        setListError('');
        loader.listInstalled().then(result => { if (current) setRecords(result); })
            .catch(error => { if (current) setListError(String(error)); })
            .finally(() => { if (current) setLoading(false); });
        return () => { current = false; };
    }, [loader, refresh]);
    const run: Operation = async work => {
        if (pending.current) return false;
        pending.current = true;
        setBusy(true);
        setNotice('');
        setInstalledId('');
        try { await work(); return true; }
        catch (error) { setNotice(error instanceof Error ? error.message : String(error)); return false; }
        finally { pending.current = false; setBusy(false); }
    };
    const rows = catalog(loader, records);
    const needle = query.trim().toLowerCase();
    const matches = needle ? rows.filter(({declaration: {name}, description}) =>
        description.toLowerCase().includes(needle) ||
        (name && (name.toLowerCase().includes(needle) || tx(name).toLowerCase().includes(needle)))) : rows;
    const pages = Math.max(1, Math.ceil(matches.length / pageSize));
    const current = Math.min(page, pages);
    const selected = rows.find(row => row.id === selection);
    const pageRows = matches.slice((current - 1) * pageSize, current * pageSize);
    const renderName = (row: CatalogRow) => <button type="button" className={styles.name}
        onClick={() => { setNotice(''); select(row.id); }}>{tx(row.name)}</button>;
    const renderDescription = (row: CatalogRow) => row.description &&
        <p className={styles.description}>{row.description}</p>;
    const renderState = (row: CatalogRow) =>
        <span className={styles.state} data-state={row.state} title={row.reason || undefined}>{tx(stateNames[row.state])}</span>;
    const renderMeta = (row: CatalogRow) => <footer className={styles.meta}>
        {view === 'list' && <code>{row.id}</code>}
        <span>{tx(categoryNames[row.category])}</span>
        <span>v{row.version}</span>
    </footer>;

    return <section className={workbench.page}>
        <WorkbenchManagementHeader title={tx('插件管理')} total={matches.length} view={view} onViewChange={setView} translate={tx}>
            <label htmlFor="plugin-search" className={styles.visuallyHidden}>{tx('搜索插件')}</label>
            <Input id="plugin-search" className={workbench.searchField} controlClassName={workbench.searchControl}
                placeholder={tx('搜索插件名称或描述')} prefix={<IconSearch size={16}/>} allowClear
                value={query} onChange={value => { setQuery(value); setPage(1); }}/>
            <UploadButton label={tx('上传插件')} primary className={workbench.primaryButton} disabled={busy} onFile={file => run(async () => {
                const installed = await loader.install(file);
                setInstalledId(installed.id);
            })}/>
        </WorkbenchManagementHeader>
        {listError && <div role="alert" className={styles.error}>{listError} <Button type="default" onClick={reload}>{tx('重试')}</Button></div>}
        {!selected && notice && <p role="alert" className={styles.error}>{notice}</p>}
        {installedId && <p role="status">{tx('已安装')} · {installedId}</p>}
        {matches.length === 0 ? (!listError && <div className={workbench.empty}>
            {tx(loading ? '正在读取安装记录' : rows.length ? '没有匹配的插件' : '暂无已安装的插件')}
        </div>) : view === 'cards' ? (
            <div className={workbench.collection} data-view={view}>
                {pageRows.map(row => <article className={`${workbench.record} ${styles.card}`} key={row.id}>
                    <div className={styles.cardHeading}>
                        <div className={styles.cardIdentity}>
                            {row.logo && <PluginCardLogo logo={row.logo}/>}
                            <h2 title={tx(row.name)}>{renderName(row)}</h2>
                        </div>
                        {renderState(row)}
                    </div>
                    {renderDescription(row)}
                    {renderMeta(row)}
                </article>)}
            </div>
        ) : (
            <ul className={styles.list} data-view={view} aria-label={tx('插件')}>
                {pageRows.map(row => <li key={row.id}>
                    <div className={styles.summary}>
                        <h2>{renderName(row)}</h2>
                        {renderDescription(row)}
                        {renderMeta(row)}
                    </div>
                    <div className={styles.status}>
                        <span>{tx(row.record.enabled ? '已启用' : '已停用')}</span>
                        {renderState(row)}
                        {row.reason && <small>{row.reason}</small>}
                    </div>
                </li>)}
            </ul>
        )}
        {pages > 1 && <nav className={styles.pages} aria-label={tx('分页')}>
            <Button type="default" className={workbench.secondaryButton} disabled={current <= 1} onClick={() => setPage(current - 1)}>
                {tx('上一页')}
            </Button>
            <span>{current} / {pages}</span>
            <Button type="default" className={workbench.secondaryButton} disabled={current >= pages} onClick={() => setPage(current + 1)}>
                {tx('下一页')}
            </Button>
        </nav>}
        {selected && <PluginDetail key={selected.id} row={selected} rows={rows} loader={loader} run={run} busy={busy}
            notice={notice} close={() => { select(''); setNotice(''); }}/>}
    </section>;
}
