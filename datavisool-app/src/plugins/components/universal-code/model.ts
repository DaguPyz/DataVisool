/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ComponentBaseProps} from '@datavisool/sdk/types';
import type {DesignerBlueprintPort} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';

export const builtins = {echarts: '5.6.0', G2Plot: '2.4.35'} as const;
export interface Dependency {
    name: string;
    version: string;
    source: 'builtin' | 'url' | 'file' | 'resource';
    url?: string;
    fileName?: string;
    script?: string;
}
export interface Program {
    html: string;
    css: string;
    javascript: string;
    actions: DesignerBlueprintPort[];
    events: DesignerBlueprintPort[];
    dependencies: Dependency[];
}
export interface CodeConfig extends ComponentBaseProps {
    code: Program;
}
export function emptyProgram(): Program {
    return {html: '', css: '', javascript: '', actions: [], events: [], dependencies: []};
}

export function scriptUrl(dep: Dependency) {
    const value = dep.url?.trim();
    if (!value || (dep.source === 'url' && !/^https?:\/\//i.test(value))) throw new Error('请填写 HTTP 或 HTTPS 脚本地址');
    const url = new URL(value, window.location.origin);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
        throw new Error('脚本地址无效');
    return url.href;
}

export function validate(program: Program) {
    for (const group of [program.actions, program.events]) {
        const names = new Set<string>();
        const ids = new Set<string>();
        for (const {id, name} of group) {
            if (!/^(action|event)_[\w-]+$/.test(id) || ids.has(id)) throw new Error('蓝图接口标识无效或重复');
            if (!name.trim() || names.has(name)) throw new Error('同一方向的蓝图接口名称不能为空或重复');
            ids.add(id);
            names.add(name);
        }
    }
    const names = new Set<string>();
    for (const dep of program.dependencies) {
        if (!/^[a-zA-Z_$][\w$]*$/.test(dep.name) || names.has(dep.name))
            throw new Error('请为每个库填写唯一的全局变量名，如 echarts');
        names.add(dep.name);
        if (dep.source === 'builtin') {
            if (!Object.hasOwn(builtins, dep.name) || builtins[dep.name as keyof typeof builtins] !== dep.version)
                throw new Error('内置库或版本不可用');
        } else if (dep.source === 'file') {
            if (!dep.script?.trim()) throw new Error('请选择有效的 JavaScript 文件');
        } else if (dep.source === 'url' || dep.source === 'resource') scriptUrl(dep);
        else throw new Error('未知的依赖来源');
    }
}
