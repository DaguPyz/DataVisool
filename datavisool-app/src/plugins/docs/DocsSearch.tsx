/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {useEffect, useState} from 'react';
import {IconX, IconTextFile, IconSearch} from '@datavisool/icons';
import type {RouterService} from '@datavisool/sdk/plugin/contracts/router';
import {getDocArticles, searchDocArticles, type DocsLocale} from './content';
import {DocsDialog} from './DocsDialog';

export function DocsSearch({onClose, router, translate, locale}: {
    onClose: () => void;
    router: Pick<RouterService, 'Link' | 'navigate'>;
    translate: (source: string) => string;
    locale: DocsLocale;
}) {
    const [query, setQuery] = useState('');
    const [hits, setHits] = useState<Awaited<ReturnType<typeof searchDocArticles>>>([]);
    const [status, setStatus] = useState<'ready' | 'loading' | 'error'>('ready');
    const {Link, navigate} = router;
    const term = query.trim();

    useEffect(() => {
        let current = true;
        if (term) {
            setStatus('loading');
            searchDocArticles(term, locale).then(results => {
                if (current) {
                    setHits(results);
                    setStatus('ready');
                }
            }).catch(() => { if (current) setStatus('error'); });
        }
        return () => { current = false; };
    }, [term, locale]);

    const items = term ? hits.map(hit => ({
        path: hit.path + (hit.headingId ? '#' + encodeURIComponent(hit.headingId) : ''),
        label: hit.headingText || hit.title,
        context: hit.headingText ? hit.title : '',
        snippet: hit.snippet,
    })) : getDocArticles(locale).map(page => ({
        path: page.path,
        label: page.title + (locale === 'en-US' && !page.translationAvailable ? ` (${translate('仅中文')})` : ''),
        context: '',
        snippet: '',
    }));
    const ready = !term || status === 'ready';

    const countLabel = translate('找到 {count} 个结果').replace('{count}', String(items.length));
    return <DocsDialog kind="search" label={translate('搜索文档')} onClose={onClose}>
        <div className="dv-docs-search-field">
            <IconSearch size={20}/>
            <input type="search" aria-label={translate('搜索文档')} placeholder={translate('搜索标题或正文…')} value={query}
                   autoFocus onChange={event => setQuery(event.target.value)}
                   onKeyDown={event => {
                       if (event.key === 'Enter' && ready && items.length) {
                           event.preventDefault();
                           void navigate(items[0].path);
                           onClose();
                       } else if (event.key === 'ArrowDown') {
                           event.preventDefault();
                           event.currentTarget.closest('dialog')?.querySelector<HTMLAnchorElement>('.dv-docs-hit')?.focus();
                       }
                   }}/>
            <button className="dv-docs-icon" aria-label={translate('关闭搜索')} onClick={onClose}><IconX size={16}/></button>
        </div>
        <div className="dv-docs-search-results">
            <p className="dv-docs-nav-title" role="status">
                {!term ? translate('文档目录') : status === 'loading' ? translate('搜索中…') : status === 'error' ? translate('搜索暂不可用，请重新输入关键词。')
                    : items.length ? countLabel : translate('没有找到相关内容，试试其他关键词。')}
            </p>
            {ready && items.map(item => <Link key={item.path} to={item.path} onClick={onClose} className="dv-docs-hit"
                onKeyDown={event => {
                    const next = event.key === 'ArrowDown' ? event.currentTarget.nextElementSibling
                        : event.key === 'ArrowUp' ? event.currentTarget.previousElementSibling : null;
                    if (next instanceof HTMLAnchorElement) {
                        event.preventDefault();
                        next.focus();
                    } else if (event.key === 'ArrowUp') {
                        event.preventDefault();
                        event.currentTarget.closest('dialog')?.querySelector('input')?.focus();
                    }
                }}>
                <IconTextFile size={16}/><span><strong>{item.label}</strong>
                    {item.context && <small>{item.context}</small>}{item.snippet && <span>{item.snippet}</span>}
                </span>
            </Link>)}
        </div>
    </DocsDialog>;
}
