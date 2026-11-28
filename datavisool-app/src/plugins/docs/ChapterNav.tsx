/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {useState} from 'react';
import {IconBookOpen, IconChevronDown, IconChevronRight} from '@datavisool/icons';
import type {RouterService} from '@datavisool/sdk/plugin/contracts/router';
import {getDocArticles, type DocArticleMeta, type DocsLocale} from './content';

interface Branch extends DocArticleMeta {
    children: Branch[];
}

function chapterTree(chapters: readonly DocArticleMeta[]): Branch[] {
    const roots: Branch[] = [];
    const parents: Branch[] = [];
    for (const chapter of chapters) {
        const branch: Branch = {...chapter, children: []};
        const parent = parents[chapter.depth - 1];
        (parent?.children ?? roots).push(branch);
        parents[chapter.depth] = branch;
        parents.length = chapter.depth + 1;
    }
    return roots;
}

function containsPath(branch: Branch, path: string): boolean {
    return branch.path === path || branch.children.some(child => containsPath(child, path));
}

function ChapterList({branches, path, close, Link, translate, locale}: {
    branches: Branch[]; path: string; close?: () => void; Link: RouterService['Link']; translate: (source: string) => string; locale: DocsLocale;
}) {
    const [expanded, setExpanded] = useState<Record<string, boolean>>({});
    return <ul>{branches.map(branch => {
        const hasChildren = !!branch.children.length;
        const open = expanded[branch.id] ?? containsPath(branch, path);
        return <li key={branch.id}>
            <div className="dv-docs-chapter-row">
                <Link to={branch.path} onClick={close}
                      aria-current={branch.path === path ? 'page' : undefined}>
                    {branch.title}{locale === 'en-US' && !branch.translationAvailable ? ` (${translate('仅中文')})` : ''}
                </Link>
                {hasChildren && <button type="button"
                    aria-label={translate(open ? '收起{chapter}' : '展开{chapter}').replace('{chapter}', () => branch.title)}
                    aria-expanded={open} onClick={() => setExpanded(previous => ({...previous, [branch.id]: !open}))}>
                    {open ? <IconChevronDown size={12}/> : <IconChevronRight size={12}/>}
                </button>}
            </div>
            {hasChildren && open && <ChapterList branches={branch.children} path={path} close={close} Link={Link} translate={translate} locale={locale}/>}
        </li>;
    })}</ul>;
}

export function ChapterNav({path, close, Link, translate, locale}: {path: string; close?: () => void; Link: RouterService['Link']; translate: (source: string) => string; locale: DocsLocale}) {
    const guide = chapterTree(getDocArticles(locale));
    return <nav aria-label={translate('文档目录')} className="dv-docs-chapters">
        <div className="dv-docs-nav-title"><IconBookOpen size={16}/>{translate('使用指南')}</div>
        <ChapterList branches={guide} path={path} close={close} Link={Link} key={path} translate={translate} locale={locale}/>
    </nav>;
}
