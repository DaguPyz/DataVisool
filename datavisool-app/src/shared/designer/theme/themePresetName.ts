/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

const BUILT_IN_THEME_NAMES: Record<string, string> = {
    '0': '科技风格(默认主题)',
    '1': '烈焰战区',
    '3': '复古工业',
    '4': '数字森林',
    '5': '星际远航',
    '9': '未来主义',
    '10': '核能核心',
};

/** Returns a source label only for an unmodified built-in preset; user names stay intact. */
export function getBuiltInThemeName(theme?: {id?: string; name?: string}) {
    if (!theme?.id || !theme.name || BUILT_IN_THEME_NAMES[theme.id] !== theme.name)
        return undefined;
    return theme.name;
}
