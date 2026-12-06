/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {cp, mkdir, readFile, rename, rm, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {build} from 'vite';
import {zipSync} from 'fflate';
import {pluginHostModules, validatePluginManifest} from '@datavisool/sdk/plugin-package';
import {validatePluginArchive} from '@datavisool/sdk/plugin-package/archive';

const cli = createRequire(import.meta.url)('../package.json');
const templates = new URL('../plugin-templates/', import.meta.url);
const templateInfo = new Map([
    ['component', ['销售条形图', '在画布中用条形图展示销售数据。', 'component', ['designerLayerRenderers'], [], [], {type: 'image', src: './src/bars.svg'}]],
    ['service', ['天气查询', '提供按城市查询示例天气的服务。', 'service', [], [], ['acme.weatherQuery'], {type: 'icon', name: 'IconSearch'}]],
    ['workbench', ['天气面板', '在工作台中查询并显示城市天气。', 'workbench', ['workbenchPages'], ['acme.weatherQuery'], [], {type: 'icon', name: 'IconChartScreen'}]],
    ['blank', ['空白插件', '', 'system', [], [], []]],
]);
const json = value => JSON.stringify(value, null, 2) + '\n';

export async function createPluginProject(id, destination = id, {template, name, description}) {
    const info = templateInfo.get(template);
    if (!info) throw new Error('未知模板，可选 ' + [...templateInfo.keys()].join('、'));
    const [title, defaultDescription, category, requires, runtimeRequires, provides, logo] = info;
    const manifest = validatePluginManifest({protocolVersion: 1, id, name: name ?? title, description: description ?? defaultDescription, category, logo,
        version: '1.0.0', sdk: '^0.1.1', entry: './esm/entry.js', requires, runtimeRequires, provides});
    const root = path.resolve(destination);
    await mkdir(path.dirname(root), {recursive: true});
    await mkdir(root); // Never merge a template into an existing project.
    try {
        await cp(new URL(template + '/', templates), path.join(root, 'src'), {recursive: true});
        await cp(new URL('tsconfig.json', templates), path.join(root, 'tsconfig.json'));
        await writeFile(path.join(root, 'manifest.json'), json(manifest));
        await writeFile(path.join(root, 'package.json'), json({name: id.toLowerCase(), private: true, version: manifest.version,
            type: 'module', scripts: {dev: 'datavisool-cli plugin dev', build: 'datavisool-cli plugin build', check: 'tsc --noEmit'},
            devDependencies: {'datavisool-cli': '^' + cli.version, '@datavisool/sdk': manifest.sdk, 'react': '18.2.0',
                '@types/react': '^18.2.0', typescript: '^5.0.2'}}));
    } catch (error) {
        await rm(root, {recursive: true, force: true});
        throw error;
    }
    console.log('已创建应用插件：' + root);
}

/** Use exactly the same compiler and G validation for ZIPs and watched builds. */
export async function compilePlugin(root, {watch = false, outDir, publish}) {
    const manifestPath = path.join(root, 'manifest.json');
    let manifest;
    let logoPath;
    async function publishBundle(output) {
        const files = new Map([['manifest.json', Buffer.from(json(manifest))]]);
        for (const item of output) {
            const content = item.type === 'chunk' ? item.code : item.source;
            if (files.has(item.fileName)) throw new Error('插件包文件重名：' + item.fileName);
            files.set(item.fileName, Buffer.from(content));
        }
        if (logoPath && !files.has(logoPath)) {
            const logo = await readFile(path.join(root, logoPath)).catch(error => {
                throw new Error(`读取 logo 图片 '${logoPath}' 失败：${error.message}`, {cause: error});
            });
            files.set(logoPath, logo);
        }
        validatePluginArchive([...files.keys()], name => files.get(name).toString('utf8'));
        await publish(manifest, files);
    }
    const result = await build({
        root, base: './', configFile: false, publicDir: false, logLevel: 'warn',
        esbuild: {jsx: 'automatic'},
        define: {'process.env.NODE_ENV': JSON.stringify(watch ? 'development' : 'production')},
        build: {
            outDir, write: watch, emptyOutDir: false, watch: watch ? {} : null, sourcemap: watch,
            minify: !watch, assetsInlineLimit: 0, modulePreload: false, target: 'es2020',
            rollupOptions: {
                input: path.join(root, 'src/entry.ts'), preserveEntrySignatures: 'strict', external: pluginHostModules,
                output: {format: 'es', entryFileNames: () => manifest.entry.replace(/^\.\//, ''),
                    chunkFileNames: 'chunks/[name]-[hash].js', assetFileNames: 'assets/[name]-[hash][extname]',
                    sourcemapPathTransform(source, mapPath) {
                        const file = path.relative(root, path.resolve(path.dirname(mapPath), source)).split(path.sep).join('/');
                        return 'datavisool:///' + manifest.id + '/' + file;
                    }},
            },
        },
        plugins: [{
            name: 'datavisool-plugin-package', enforce: 'post',
            async buildStart() {
                this.addWatchFile(manifestPath);
                manifest = validatePluginManifest(JSON.parse(await readFile(manifestPath, 'utf8')));
                logoPath = manifest.logo?.type === 'image' ? manifest.logo.src.replace(/^\.\//, '') : undefined;
                if (logoPath) this.addWatchFile(path.join(root, logoPath));
            },
            writeBundle(_options, bundle) { return publishBundle(Object.values(bundle)); },
        }],
    });
    if (!watch) await publishBundle(result.output);
    return result;
}

export async function buildPluginZip(root) {
    await compilePlugin(root, {publish: async (manifest, files) => {
        const out = path.join(root, 'dist', manifest.id + '-' + manifest.version + '.zip');
        await mkdir(path.dirname(out), {recursive: true});
        const temp = out + '.' + randomUUID() + '.tmp';
        try {
            await writeFile(temp, zipSync(Object.fromEntries(files)));
            await rename(temp, out);
        } finally {
            await rm(temp, {force: true});
        }
        console.log('已生成插件包：' + out);
    }});
}
