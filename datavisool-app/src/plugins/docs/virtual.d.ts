declare module 'virtual:user-guide/catalog' {
    const loaders: Record<string, () => Promise<import('./content').DocArticle>>;
    export default loaders;
}

declare module 'virtual:user-guide/navigation' {
    const navigation: readonly import('./content').DocArticleMeta[];
    export default navigation;
}

declare module 'virtual:user-guide/search-index' {
    const index: import('./content').SearchEntry[];
    export default index;
}

declare module 'virtual:user-guide/catalog-en' {
    const loaders: Record<string, () => Promise<import('./content').DocArticle>>;
    export default loaders;
}

declare module 'virtual:user-guide/navigation-en' {
    const navigation: readonly import('./content').DocArticleMeta[];
    export default navigation;
}

declare module 'virtual:user-guide/search-index-en' {
    const index: import('./content').SearchEntry[];
    export default index;
}
