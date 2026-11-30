/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import GithubSlugger from 'github-slugger';
import {remark} from 'remark';
import remarkGfm from 'remark-gfm';
import {createPluginDocArticlesByLocale, pluginOutlineFile} from './plugin-docs.mjs';

const roots = {
    'zh-CN': fileURLToPath(new URL('../../docs/zh-cn/', import.meta.url)),
    'en-US': fileURLToPath(new URL('../../docs/en-us/', import.meta.url)),
};
const assetRoot = roots['zh-CN'];
const navigationFile = fileURLToPath(new URL('../src/plugins/docs/navigation.json', import.meta.url));
const prefix = 'virtual:user-guide/';
const parser = remark().use(remarkGfm);
const isExternal = url => /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(url);
const quote = JSON.stringify;

function nodeText(node) {
    if (node.type === 'image') return node.alt || '';
    if (typeof node.value === 'string') return node.value;
    const inline = ['paragraph', 'heading', 'emphasis', 'strong', 'delete', 'link', 'linkReference'].includes(node.type);
    return (node.children || []).map(nodeText).join(inline ? '' : ' ');
}

function readArticle(meta, markdown) {
    const tree = parser.parse(markdown);
    const slugger = new GithubSlugger();
    const headings = [];
    const sections = [{text: ''}];
    const images = new Set();
    const imageAlt = new Map();
    const links = new Set();
    const definitions = new Map(tree.children.filter(n => n.type === 'definition').map(n => [n.identifier, n.url]));
    function references(node) {
        const url = node.url ?? definitions.get(node.identifier);
        if (url && (node.type === 'image' || node.type === 'imageReference')) {
            const key = decodeURI(url);
            if (!imageAlt.has(key)) imageAlt.set(key, node.alt ?? '');
        }
        if (url && !isExternal(url)) {
            if (node.type === 'image' || node.type === 'imageReference') images.add(url);
            if (node.type === 'link' || node.type === 'linkReference') links.add(url);
        }
        node.children?.forEach(references);
    }
    references(tree);

    let title;
    let titleLine;
    let titleId;
    for (const node of tree.children) {
        const text = nodeText(node).trim();
        if (node.type === 'heading') {
            const id = slugger.slug(text);
            if (node.depth === 1 && !title) {
                title = text;
                titleLine = node.position.start.line;
                titleId = id;
                continue;
            }
            headings.push({id, text, level: node.depth, line: node.position.start.line});
            sections.push({headingText: text, headingId: id, text: ''});
        } else if (text && node.type !== 'definition') {
            const section = sections[sections.length - 1];
            section.text = [section.text, text].filter(Boolean).join(' ');
        }
    }
    if (!title) throw new Error(meta.sourcePath + ' 缺少一级标题');
    return {meta, markdown, title, titleLine, titleId, headings, sections, images, imageAlt, links};
}

function targetPath(sourcePath, url) {
    const decoded = decodeURI(url).normalize('NFC');
    return path.posix.normalize(decoded.startsWith('/')
        ? decoded.replace(/^\/docs\/zh-cn(?:\/|$)|^\//, '')
        : path.posix.join(path.posix.dirname(sourcePath), decoded));
}

function mapLocalizedHeadings(current, counterpart) {
    const currentHeadings = [{id: current.titleId, level: 1}, ...current.headings];
    const counterpartHeadings = [{id: counterpart.titleId, level: 1}, ...counterpart.headings];
    const aliases = {};
    for (let index = 0; index < Math.min(currentHeadings.length, counterpartHeadings.length); index += 1) {
        if (currentHeadings[index].level === counterpartHeadings[index].level) {
            aliases[counterpartHeadings[index].id] = currentHeadings[index].id;
        }
    }
    current.localizedHeadingAliases = aliases;
}

function readGuideArticles(locale, nav, pluginArticles) {
    const root = roots[locale];
    const entries = [];
    for (const meta of nav.articles) {
        const source = path.join(root, meta.sourcePath);
        if (!fs.statSync(source, {throwIfNoEntry: false})?.isFile()) continue;
        const article = readArticle(meta, fs.readFileSync(source, 'utf8'));
        article.meta = {...meta, title: locale === 'zh-CN' ? meta.title : article.title, translationAvailable: true};
        entries.push(article);
    }
    const startChapter = entries.findIndex(article => article.meta.id === 'start');
    entries.splice(startChapter < 0 ? entries.length : startChapter, 0,
        ...pluginArticles.map(({meta, markdown, plugins}) => ({...readArticle(meta, markdown), plugins})));
    return entries;
}

function createGuide(locale, nav, entries, counterparts, {articles, watchFiles}) {
    const root = roots[locale];
    const counterpartById = new Map(counterparts.map(article => [article.meta.id, article]));
    for (const article of entries) {
        const counterpart = counterpartById.get(article.meta.id);
        if (counterpart) mapLocalizedHeadings(article, counterpart);
    }
    const availableById = new Map(entries.map(article => [article.meta.id, article]));
    const sourceArticles = nav.articles.map(meta => availableById.get(meta.id)?.meta ?? {...meta, translationAvailable: false});
    const pluginEntries = articles.map(({meta}) => ({...meta, translationAvailable: true}));
    const startIndex = sourceArticles.findIndex(article => article.id === 'start');
    sourceArticles.splice(startIndex < 0 ? sourceArticles.length : startIndex, 0, ...pluginEntries);
    const allMetadata = [...nav.articles, ...pluginEntries];
    const byId = new Map(entries.map(a => [a.meta.id, a]));
    const byMetadataSource = new Map(allMetadata.map(meta => [meta.sourcePath, meta]));
    const byMetadataRoute = new Map(allMetadata.map(meta => [meta.path, meta]));
    const indexMetadata = allMetadata.find(meta => meta.id === 'index');
    if (indexMetadata) byMetadataRoute.set('/docs', indexMetadata);
    const bySource = new Map(entries.map(a => [a.meta.sourcePath, a]));
    const byRoute = new Map(entries.map(a => [a.meta.path, a]));
    if (byId.size !== entries.length || bySource.size !== entries.length) throw new Error('文档目录包含重复的页面');
    const modules = new Map();
    for (const article of entries) {
        const {meta, title, markdown, headings, titleLine, titleId} = article;
        const imports = [];
        const images = [];
        for (const url of article.images) {
            const relativeAsset = targetPath(meta.sourcePath, url);
            const localizedFile = path.resolve(root, relativeAsset);
            const sharedFile = path.resolve(assetRoot, relativeAsset);
            const file = fs.statSync(localizedFile, {throwIfNoEntry: false})?.isFile() ? localizedFile : sharedFile;
            if (!file.startsWith(assetRoot) && !file.startsWith(root) || !fs.statSync(file, {throwIfNoEntry: false})?.isFile())
                throw new Error(meta.sourcePath + ' 引用了不存在的图片 ' + url);
            const name = 'img' + images.length;
            imports.push('import ' + name + ' from ' + quote(file + '?url&no-inline'));
            images.push(quote(decodeURI(url)) + ': ' + name);
        }
        const links = {};
        for (const url of article.links) {
            const [, pathname, query, fragment] = /^([^?#]*)(\?[^#]*)?(#.*)?$/.exec(url);
            const key = pathname ? targetPath(meta.sourcePath, pathname) : meta.sourcePath;
            const target = byRoute.get(decodeURI(pathname)) || bySource.get(key) || bySource.get(key + '.md') || byId.get(key);
            const targetMeta = target?.meta ?? byMetadataRoute.get(decodeURI(pathname)) ?? byMetadataSource.get(key)
                ?? byMetadataSource.get(key + '.md') ?? allMetadata.find(item => item.id === key)
                ?? (key === '.' ? allMetadata.find(item => item.id === 'index') : undefined);
            if (!targetMeta) throw new Error(meta.sourcePath + ' 引用了未登记的页面 ' + url);
            if (target && fragment && ![target.titleId, ...target.headings.map(h => h.id)].includes(decodeURIComponent(fragment.slice(1))))
                throw new Error(meta.sourcePath + ' 引用了不存在的章节 ' + url);
            links[decodeURI(url)] = targetMeta.path + (query ?? '') + (fragment ?? '');
        }
        const data = {...meta, title, markdown, headings, titleLine, titleId, links, plugins: article.plugins,
            imageAlt: Object.fromEntries(article.imageAlt),
            localizedHeadingAliases: article.localizedHeadingAliases ?? {}};
        modules.set(meta.id, imports.join('\n') + '\nexport default {...' + quote(data) + ', images: {' + images.join(',') + '}}');
    }
    const index = entries.flatMap(({meta, title, sections, plugins = []}) => [
        {id: meta.id, title, navTitle: meta.title, path: meta.path, sections},
        ...plugins.map(plugin => ({
            id: meta.id + '?plugin=' + plugin.id, title: plugin.id + ' · ' + plugin.name, navTitle: plugin.name,
            path: meta.path + '?plugin=' + encodeURIComponent(plugin.id),
            sections: [{text: [plugin.name, plugin.version, ...plugin.provides.map(c => c.id), ...plugin.dependencies.map(d => d.service)].join(' · ')}],
        })),
    ]);
    return {modules, index, navigation: sourceArticles, watchFiles};
}

/** Build the article graph from published Markdown. Vite fingerprints the images each page actually uses. */
export default function userGuidePlugin() {
    let guides;
    let pluginInputs = new Set([pluginOutlineFile]);
    const isGuideInput = file => file === navigationFile || Object.values(roots).some(root => file.startsWith(root)) || pluginInputs.has(file);

    return {
        name: 'datavisool-user-guide',
        resolveId(id) {
            if (id.startsWith(prefix)) return '\0' + id;
        },
        load(id) {
            if (!id.startsWith('\0' + prefix)) return;
            if (!guides) {
                const nav = JSON.parse(fs.readFileSync(navigationFile, 'utf8'));
                const pluginDocsByLocale = createPluginDocArticlesByLocale();
                const chinese = readGuideArticles('zh-CN', nav, pluginDocsByLocale['zh-CN'].articles);
                const english = readGuideArticles('en-US', nav, pluginDocsByLocale['en-US'].articles);
                guides = {
                    'zh-CN': createGuide('zh-CN', nav, chinese, english, pluginDocsByLocale['zh-CN']),
                    'en-US': createGuide('en-US', nav, english, chinese, pluginDocsByLocale['en-US']),
                };
                pluginInputs = new Set([...guides['zh-CN'].watchFiles, ...guides['en-US'].watchFiles]);
            }
            for (const file of pluginInputs) this.addWatchFile(file);
            const requested = id.slice(prefix.length + 1);
            const english = requested.endsWith('-en');
            const key = english ? requested.slice(0, -3) : requested;
            const guide = guides[english ? 'en-US' : 'zh-CN'];
            if (key === 'catalog') {
                const loaders = [...guide.modules.keys()].map(id =>
                    quote(id) + ': () => import(' + quote(prefix + 'articles/' + id + (english ? '-en' : '')) + ').then(m => m.default)');
                return 'export default {' + loaders.join(',\n') + '}';
            }
            if (key === 'navigation') return 'export default ' + quote(guide.navigation);
            if (key === 'search-index') return 'export default ' + quote(guide.index);
            if (key.startsWith('articles/')) return guide.modules.get(key.slice('articles/'.length));
        },
        watchChange(file) {
            if (isGuideInput(file)) guides = undefined;
        },
        configureServer(server) {
            server.watcher.add([...Object.values(roots), navigationFile, pluginOutlineFile]);
            const invalidate = (_event, file) => {
                if (!isGuideInput(file)) return;
                guides = undefined;
                for (const mod of server.moduleGraph.idToModuleMap.values()) {
                    if (mod.id?.startsWith('\0' + prefix)) server.moduleGraph.invalidateModule(mod);
                }
                server.ws.send({type: 'full-reload'});
            };
            server.watcher.on('all', invalidate);
            server.httpServer?.once('close', () => server.watcher.off('all', invalidate));
        },
    };
}
