/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import loaders from 'virtual:user-guide/catalog';
import navigation from 'virtual:user-guide/navigation';
import englishLoaders from 'virtual:user-guide/catalog-en';
import englishNavigation from 'virtual:user-guide/navigation-en';
import type {DocPlugin} from './pluginGraph';

export interface DocHeading {
    id: string;
    text: string;
    level: number;
    line: number;
}

export interface DocArticleMeta {
    id: string;
    title: string;
    path: string;
    depth: number;
    sourcePath?: string;
    translationAvailable?: boolean;
}

export interface DocArticle extends DocArticleMeta {
    links: Record<string, string>;
    images: Record<string, string>;
    imageAlt: Record<string, string>;
    localizedHeadingAliases?: Record<string, string>;
    titleLine: number;
    titleId: string;
    headings: DocHeading[];
    markdown: string;
    plugins?: DocPlugin[];
}

export type DocsLocale = 'zh-CN' | 'en-US';

export interface DocSearchResult {
    id: string;
    title: string;
    path: string;
    snippet: string;
    headingText?: string;
    headingId?: string;
}

export const DOC_ARTICLES = navigation;

export function getDocArticles(locale: DocsLocale): readonly DocArticleMeta[] {
    return locale === 'en-US' ? englishNavigation : navigation;
}

interface SearchSection {
    headingText?: string;
    headingId?: string;
    text: string;
}

export interface SearchEntry {
    id: string;
    title: string;
    navTitle: string;
    path: string;
    sections: SearchSection[];
}

export function loadDocArticle(id: string, locale: DocsLocale = 'zh-CN'): Promise<DocArticle> {
    const loader = (locale === 'en-US' ? englishLoaders : loaders)[id];
    if (!loader) {
        return Promise.reject(new DocTranslationUnavailableError(id, locale));
    }
    return loader();
}

export class DocTranslationUnavailableError extends Error {
    constructor(id: string, locale: DocsLocale) {
        super(`Documentation article ${id} is not available in ${locale}`);
        this.name = 'DocTranslationUnavailableError';
    }
}

export async function searchDocArticles(query: string, locale: DocsLocale = 'zh-CN'): Promise<DocSearchResult[]> {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) {
        return [];
    }

    const {default: articles} = locale === 'en-US'
        ? await import('virtual:user-guide/search-index-en')
        : await import('virtual:user-guide/search-index');
    const terms = normalizedQuery.split(/\s+/).filter(Boolean);
    const results: Array<{score: number; result: DocSearchResult}> = [];

    for (const article of articles) {
        const title = article.title.toLocaleLowerCase();
        const navTitle = article.navTitle.toLocaleLowerCase();
        const titleMatches = terms.every(term => title.includes(term) || navTitle.includes(term));
        let bestSection: SearchSection | undefined;
        let bestScore = titleMatches ? (title === normalizedQuery ? 100 : 70) : 0;

        for (const section of article.sections) {
            const heading = section.headingText?.toLocaleLowerCase() ?? "";
            const text = section.text.toLocaleLowerCase();
            const sectionMatches = terms.every(term => heading.includes(term) || text.includes(term));
            if (!sectionMatches) {
                continue;
            }

            const score = (heading && terms.every(term => heading.includes(term)) ? 45 : 0)
                + (text && terms.every(term => text.includes(term)) ? 25 : 0)
                + (section.headingId ? 1 : 0);
            if (score > bestScore) {
                bestSection = section;
                bestScore = score;
            }
        }

        if (bestScore === 0) {
            continue;
        }

        results.push({
            score: bestScore,
            result: {
                id: article.id,
                title: article.title,
                path: article.path,
                snippet: bestSection ? makeSnippet(bestSection.text, terms) : article.sections.find(section => section.text)?.text.slice(0, 96) || '',
                headingText: bestSection?.headingText,
                headingId: bestSection?.headingId,
            },
        });
    }

    return results
        .sort((left, right) => right.score - left.score || left.result.title.localeCompare(right.result.title, locale))
        .slice(0, 12)
        .map(({result}) => result);
}

function makeSnippet(text: string, terms: string[]): string {
    const cleanText = text.replace(/\s+/g, " ").trim();
    const lowerText = cleanText.toLocaleLowerCase();
    const matchPositions = terms.map(term => lowerText.indexOf(term)).filter(position => position >= 0);
    const firstMatch = matchPositions.length ? Math.min(...matchPositions) : 0;
    const start = Math.max(0, firstMatch - 38);
    const end = Math.min(cleanText.length, start + 100);
    return `${start > 0 ? "…" : ""}${cleanText.slice(start, end)}${end < cleanText.length ? "…" : ""}`;
}
