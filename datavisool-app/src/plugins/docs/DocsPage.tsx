/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {lazy, Suspense, useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore} from 'react';
import {IconArrowLeft, IconArrowRight, IconX, IconMenu, IconList, IconMoon, IconChevronRight, IconSearch, IconDaylight} from '@datavisool/icons';
import type {RouteLocation, RouterService} from '@datavisool/sdk/plugin/contracts/router';
import type {I18nBinding} from '@datavisool/sdk/plugin/contracts/i18n';
import {ChapterNav} from './ChapterNav';
import legacyHeadings from './legacy-headings.json';
import logo from '@/shared/assets/datavisool-logo.webp';
import {getDocArticles, loadDocArticle, type DocArticle, type DocsLocale} from './content';
import MarkdownArticle from './article';
import {DocsDialog} from './DocsDialog';
import {DocsSearch} from './DocsSearch';
import './docs.less';

const guideHome = '/docs/zh-cn';
const themeKey = 'datavisool-docs-theme';
const PluginExplorer = lazy(() => import('./PluginExplorer'));

function savedTheme() {
    try { return localStorage.getItem(themeKey) === 'light' ? 'light' : 'dark'; }
    catch { return 'dark'; }
}

function PageToc({article, active, close, Link, translate}: {
    article: DocArticle; active: string; close?: () => void; Link: RouterService['Link']; translate: (source: string) => string;
}) {
    if (!article.headings.length) return null;
    return <nav aria-label={translate('本页目录')} className="dv-docs-toc">
        <div className="dv-docs-nav-title"><IconList size={15}/>{translate('本页目录')}</div>
        {article.headings.map(heading => <Link key={heading.id} to={article.path + '#' + encodeURIComponent(heading.id)}
            data-level={heading.level} aria-current={active === heading.id ? 'location' : undefined}
            onClick={close}>{heading.text}</Link>)}
    </nav>;
}

export default function DocsPage({workbenchPath, location, router, i18n}: {
    workbenchPath?: string; location: RouteLocation; router: Pick<RouterService, 'Link' | 'navigate'>; i18n: I18nBinding;
}) {
    const locale = useSyncExternalStore(i18n.subscribeLocale, i18n.i18n.getLocale);
    const tx = i18n.i18n.translate;
    const {pathname, hash, key: locationKey} = location;
    const {Link, navigate} = router;
    let path = pathname.replace(/\/+$/, '');
    try { path = decodeURI(path); } catch { /* An invalid address falls through to the missing-page view. */ }
    const collection = getDocArticles(locale);
    const pageIndex = collection.findIndex(page => page.path === path);
    const page = collection[pageIndex];
    const [loaded, setLoaded] = useState<{locale: DocsLocale; article: DocArticle}>();
    const [failed, setFailed] = useState('');
    const [translationUnavailable, setTranslationUnavailable] = useState(false);
    const [active, setActive] = useState('');
    const [overlay, setOverlay] = useState<'search' | 'menu' | null>(null);
    const [image, setImage] = useState<{src: string; alt: string; source: string; locale: DocsLocale} | null>(null);
    const openImage = useCallback((src: string, alt: string, source: string) => setImage({src, alt, source, locale}), [locale]);
    const [theme, setTheme] = useState(savedTheme);
    const article = loaded?.locale === locale && loaded.article.id === page?.id ? loaded.article : undefined;
    const scrollKey = article?.plugins ? article.id : locationKey;
    const anchorPath = hash ? path + location.search : '';
    const imageAlt = image && (image.locale === locale ? image.alt : article?.imageAlt[image.source]) || '';
    const close = () => setOverlay(null);

    useEffect(() => {
        let current = true;
        setFailed('');
        setTranslationUnavailable(false);
        setLoaded(undefined);
        if (page && locale === 'en-US' && !page.translationAvailable) {
            setTranslationUnavailable(true);
            return () => { current = false; };
        }
        if (page) loadDocArticle(page.id, locale).then(result => {
            if (current) setLoaded({locale, article: result});
        }).catch(() => { if (current) setFailed(page.id); });
        return () => { current = false; };
    }, [page, locale]);

    useEffect(() => {
        const previous = document.title;
        document.title = (translationUnavailable ? tx('英文版暂未提供') : article?.title || page?.title || tx('未找到文档'))
            + ' · ' + tx('DataVisool 文档');
        return () => { document.title = previous; };
    }, [article, page, translationUnavailable, tx]);

    useEffect(() => {
        const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
        const original = viewport?.content;
        if (viewport) viewport.content = 'width=device-width, initial-scale=1';
        const onKey = (event: KeyboardEvent) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault();
                setImage(null);
                setOverlay('search');
            }
        };
        window.addEventListener('keydown', onKey);
        return () => {
            window.removeEventListener('keydown', onKey);
            if (viewport && original !== undefined) viewport.content = original;
        };
    }, []);

    useLayoutEffect(() => {
        if (!article) return;
        let anchor = hash.slice(1);
        try { anchor = decodeURIComponent(anchor); } catch { /* Keep the original fragment. */ }
        const aliases: Record<string, Record<string, string>> = legacyHeadings;
        const currentChineseAnchor = aliases[article.id]?.[anchor] ?? anchor;
        const localizedAnchor = article.localizedHeadingAliases?.[currentChineseAnchor] ?? currentChineseAnchor;
        if (localizedAnchor !== anchor && document.getElementById(localizedAnchor)) {
            void navigate(anchorPath + '#' + encodeURIComponent(localizedAnchor), {replace: true});
            return;
        }
        const target = anchor && (document.getElementById(localizedAnchor) || document.getElementById(anchor));
        if (target) target.scrollIntoView();
        else window.scrollTo(0, 0);
    }, [article, hash, scrollKey, navigate, anchorPath]);

    useEffect(() => {
        if (!article) return;
        const headings = article.headings.map(h => document.getElementById(h.id)).filter((h): h is HTMLElement => !!h);
        const track = () => {
            let current = '';
            for (const heading of headings) {
                if (heading.getBoundingClientRect().top > 115) break;
                current = heading.id;
            }
            if (headings.length && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
                current = headings[headings.length - 1].id;
            }
            setActive(current);
        };
        track();
        window.addEventListener('scroll', track, {passive: true});
        window.addEventListener('resize', track);
        return () => {
            window.removeEventListener('scroll', track);
            window.removeEventListener('resize', track);
        };
    }, [article]);

    const toggleTheme = () => {
        const next = theme === 'dark' ? 'light' : 'dark';
        setTheme(next);
        try { localStorage.setItem(themeKey, next); } catch { /* The selection still applies for this visit. */ }
    };
    const themeLabel = theme === 'dark' ? tx('切换到浅色模式') : tx('切换到深色模式');
    const localeLabel = locale === 'zh-CN' ? tx('切换到英文文档') : tx('切换到中文文档');
    const previous = collection[pageIndex - 1];
    const next = collection[pageIndex + 1];

    return <div className="dv-docs" data-theme={theme} lang={locale}>
        <a className="dv-docs-skip" href="#guide-content">{tx('跳到正文')}</a>
        <header className="dv-docs-header">
            <div className="dv-docs-header-inner">
                <Link to={guideHome} aria-label={tx('DataVisool 文档首页')} className="dv-docs-brand">
                    <img src={logo} alt=""/><span>DataVisool <strong>Docs</strong></span>
                </Link>
                <div className="dv-docs-actions">
                    <button className="dv-docs-search-trigger" aria-label={tx('搜索文档')} onClick={() => setOverlay('search')}>
                        <IconSearch size={17}/><span>{tx('搜索文档')}</span><kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}</kbd>
                    </button>
                    <button className="dv-docs-locale-toggle" aria-label={localeLabel} title={localeLabel}
                            onClick={() => i18n.i18n.setLocale(locale === 'zh-CN' ? 'en-US' : 'zh-CN')}>
                        {locale === 'zh-CN' ? 'English' : '简体中文'}
                    </button>
                    <button className="dv-docs-icon" aria-label={themeLabel} title={themeLabel} onClick={toggleTheme}>
                        {theme === 'dark' ? <IconDaylight size={18}/> : <IconMoon size={17}/>}
                    </button>
                    {workbenchPath && <Link to={workbenchPath} className="dv-docs-back" aria-label={tx('返回工作台')}>
                        <IconArrowLeft size={16}/><span>{tx('返回工作台')}</span>
                    </Link>}
                </div>
            </div>
        </header>
        <div className="dv-docs-layout">
            <aside className="dv-docs-sidebar">
                <ChapterNav path={path} Link={Link} translate={tx} locale={locale}/>
                {article && <div className="dv-docs-tablet-toc"><PageToc article={article} active={active} Link={Link} translate={tx}/></div>}
            </aside>
            <button className="dv-docs-menu-trigger" aria-label={tx('打开目录')} onClick={() => setOverlay('menu')}>
                <IconMenu size={17}/>{tx('目录')}<span>{page?.title}</span>
            </button>
            <div className={page?.id === 'develop/plugins' ? 'dv-docs-reading dv-docs-reading--plugins' : 'dv-docs-reading'}>
                <main id="guide-content" tabIndex={-1} className="dv-docs-main">
                    <nav aria-label={tx('当前位置')} className="dv-docs-crumbs"><Link to={guideHome}>{tx('文档')}</Link><IconChevronRight size={12}/><span>{page?.title || tx('未找到文档')}</span></nav>
                    {!page ? <><h1>{tx('未找到文档')}</h1><p>{tx('这个地址没有对应的文章。')}</p><Link to={guideHome}>{tx('返回文档首页')}</Link></>
                        : translationUnavailable ? <><h1>{tx('英文版暂未提供')}</h1>
                            <p>{tx('这篇文章目前只有中文版本：')} {page.title}</p>
                            <button type="button" onClick={() => i18n.i18n.setLocale('zh-CN')}>{tx('切换到中文文档')}</button></>
                        : failed === page.id ? <><h1>{tx('文档加载失败')}</h1><button onClick={() => window.location.reload()}>{tx('重新加载')}</button></>
                        : !article ? <p role="status">{tx('正在加载文档…')}</p>
                        : <>
                            <h1 id={article.titleId}>{article.title}</h1>
                            <MarkdownArticle article={article} onImageClick={openImage} Link={Link} translate={tx}/>
                            {article.plugins && <div id="plugin-dependencies">
                                <Suspense fallback={<p role="status">{tx('正在加载文档…')}</p>}>
                                    <PluginExplorer plugins={article.plugins} path={article.path} search={location.search} router={router} translate={tx}/>
                                </Suspense>
                            </div>}
                            <nav aria-label={tx('翻页')} className="dv-docs-pager" id={article.plugins ? 'plugin-design-rules' : undefined}>
                                {previous && <Link to={previous.path} rel="prev"><IconArrowLeft size={18}/>
                                    <span><small>{tx('上一篇')}</small><strong>{previous.title}</strong></span></Link>}
                                {next && <Link to={next.path} rel="next">
                                    <span><small>{tx('下一篇')}</small><strong>{next.title}</strong></span><IconArrowRight size={18}/></Link>}
                            </nav>
                        </>}
                </main>
                {!!article?.headings.length && <aside className="dv-docs-page-nav"><PageToc article={article} active={active} Link={Link} translate={tx}/></aside>}
            </div>
        </div>
        {overlay === 'search' && <DocsSearch onClose={close} router={router} translate={tx} locale={locale}/>}
        {overlay === 'menu' && <DocsDialog label={tx('阅读目录')} kind="menu" onClose={close}>
            <div className="dv-docs-dialog-head">{tx('阅读目录')}<button className="dv-docs-icon" aria-label={tx('关闭目录')} onClick={close}><IconX size={17}/></button></div>
            <ChapterNav path={path} close={close} Link={Link} translate={tx} locale={locale}/>
            {article && <PageToc article={article} active={active} close={close} Link={Link} translate={tx}/>}
        </DocsDialog>}
        {image && <DocsDialog label={imageAlt || tx('截图预览')} kind="image" onClose={() => setImage(null)}>
            <div className="dv-docs-image-head"><span>{imageAlt}</span><button className="dv-docs-icon" aria-label={tx('关闭图片')} onClick={() => setImage(null)}><IconX size={18}/></button></div>
            <img src={image.src} alt={imageAlt}/>
        </DocsDialog>}
    </div>;
}
