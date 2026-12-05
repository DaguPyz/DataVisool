/*
 * Copyright © 2023–2026 xiaopujun. All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */
import {defineConfig} from 'vite';
import dts from 'vite-plugin-dts';
import path from 'node:path';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import manifest from './package.json';

const entryNames = Object.keys(manifest.exports).map(name => name === '.' ? 'main' : name.slice(2));

export default defineConfig(({mode}) => mode === 'server-protocol' ? {
    plugins: [{
        name: 'rhino-compatible-syntax',
        generateBundle(_options, bundle) {
            const script = bundle['protocol.js'];
            if (script.type !== 'chunk') throw new Error('Missing protocol.js chunk');
            const notices = ['acorn', 'semver'].map(name => readFileSync(path.join(__dirname, 'node_modules', name, 'LICENSE'), 'utf8'));
            script.code = '/*!\n' + notices.join('\n') + '\n*/\n' + ts.transpileModule(script.code, {
                compilerOptions: {target: ts.ScriptTarget.ES5, downlevelIteration: true},
            }).outputText;
        },
    }],
    // Maven embeds the same static validator as the CLI in its existing Rhino runtime.
    build: {
        target: 'es2015',
        minify: false,
        outDir: 'target/plugin-package',
        lib: {entry: 'src/plugin-package/archive.ts', formats: ['iife'], name: 'PluginArchive', fileName: () => 'protocol.js'},
    },
} : {
    plugins: [dts({include: ['src'], entryRoot: 'src'})],
    build: {
        copyPublicDir: false,
        lib: {
            entry: Object.fromEntries(entryNames.map(name => [name, path.resolve(__dirname, `src/${name}.ts`)])),
            formats: ['es'],
            fileName: (_format, name) => `${name}.js`,
        },
        rollupOptions: {
            // Include semver in the protocol ESM so first use in Vite dev does not restart the host.
            output: {
                banner: chunk => chunk.name === 'plugin-package'
                    ? '/*!\n' + readFileSync(path.join(__dirname, 'node_modules/semver/LICENSE'), 'utf8') + '\n*/' : '',
            },
            external: id => /^(react|react-dom|@datavisool\/icons|acorn|nanoid)(\/|$)/.test(id),
        },
    },
});
