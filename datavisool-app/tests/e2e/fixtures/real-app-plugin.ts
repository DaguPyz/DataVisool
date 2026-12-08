/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {execFile} from 'node:child_process';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {unzipSync} from 'fflate';
import type {PluginManifest} from '@datavisool/sdk/plugin-package';

const exec = promisify(execFile);
const cli = fileURLToPath(new URL('../../../../datavisool-cli/bin/index.js', import.meta.url));

export async function buildAppPlugin(root: string, manifest: Pick<PluginManifest, 'id' | 'name' | 'version'> & Partial<PluginManifest>,
    sources: Record<string, string>,
) {
    const project = path.join(root, `${manifest.id}-${manifest.version}`);
    await exec(process.execPath, [cli, 'plugin', 'create', manifest.id, project, '-t', 'blank', '--name', manifest.name]);
    const manifestFile = path.join(project, 'manifest.json');
    await writeFile(manifestFile, JSON.stringify({...JSON.parse(await readFile(manifestFile, 'utf8')), ...manifest}));
    for (const [name, content] of Object.entries(sources)) {
        const destination = path.join(project, 'src', name);
        await mkdir(path.dirname(destination), {recursive: true});
        await writeFile(destination, content);
    }
    await exec(process.execPath, [cli, 'plugin', 'build'], {cwd: project});
    const file = path.join(project, 'dist', `${manifest.id}-${manifest.version}.zip`);
    const members = Object.keys(unzipSync(await readFile(file)));
    return {file, members};
}

export const probeLayerId = 'installed-plugin-probe';
export const probePublishedLogo = 'src/中文 标识.svg';
export const probeComponentName = '发布插件组件';
export const probeLabel = (version: string) => `插件版本 ${version}`;
export const probeDetails = (version: string) => `插件分块 ${version}`;
const probeComponentType = (id: string) => `InstalledPluginProbe${id.replace(/[^a-z0-9]/g, '')}`;
export const probeLayerConfig = (id: string) => ({
    id: probeLayerId, type: probeComponentType(id), name: probeComponentName, x: 20, y: 305, width: 320, height: 130, order: 1,
});
export const probeComponentConfig = (id: string) => ({base: {id: probeLayerId, type: probeComponentType(id), name: probeComponentName}});

export function buildComponentPackage(root: string, id: string, version: string, width: number, border: number) {
    return buildAppPlugin(root, {
        id, name: probeComponentName, version, category: 'component',
        description: `用于真实发布验证的组件 ${version}`,
        requires: ['designerLayerRenderers'],
        entry: './esm/入口 文件.mjs',
        logo: {type: 'image', src: `./${probePublishedLogo}`},
    }, {
        'entry.ts': `
import type {PluginContext} from '@datavisool/sdk/plugin';
import {designerLayerRenderersKey} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';

export function activate(context: PluginContext) {
    const styles = document.createElement('link');
    styles.rel = 'stylesheet';
    styles.href = new URL('./probe.css', import.meta.url).href;
    document.head.append(styles);
    context.onDispose(() => styles.remove());
    context.onDispose(context.get(designerLayerRenderersKey).registerReactComponent({
        baseInfo: {compName: '${probeComponentName}', compKey: '${probeComponentType(id)}', categorize: 'chart', width: 320, height: 120},
        thumbnail: new URL('./中文 标识.svg', import.meta.url).href,
        events: [],
        createInitialConfig: () => ({base: {id: '', name: '${probeComponentName}', type: '${probeComponentType(id)}'}}),
        loadView: () => import('./ProbeView'),
    }));
}
`,
        'ProbeView.tsx': `
import {useState} from 'react';

export default function ProbeView() {
    const [details, setDetails] = useState('');
    return <div className="e2e-plugin-probe">
        <span>${probeLabel(version)}</span>
        <img alt="已发布插件图片" src={new URL('./中文 标识.svg', import.meta.url).href}/>
        <button type="button" onClick={() => import('./ProbeDetails').then(module => setDetails(module.details))}>加载插件分块</button>
        {details && <output>{details}</output>}
    </div>;
}
`,
        'ProbeDetails.ts': `export const details = ${JSON.stringify(probeDetails(version))};\n`,
        'probe.css': `.e2e-plugin-probe { border-left: ${border}px solid #306ca7; }\n`,
        '中文 标识.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="24"><rect width="${width}" height="24" fill="#306ca7"/></svg>`,
    });
}
