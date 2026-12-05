/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createRequire} from 'node:module';
import type {Plugin, ResolvedConfig} from 'vite';
import {pluginHostModules} from '@datavisool/sdk/plugin-package';

const require = createRequire(import.meta.url);
const prefix = 'virtual:datavisool-host/';

/** Emit small ESM facades in the host build so plugin imports share its React and SDK instances. */
export default function pluginHostModulesMap(): Plugin {
    let config: ResolvedConfig;
    return {
        name: 'datavisool-plugin-host-modules',
        configResolved(value) { config = value; },
        resolveId(id) {
            if (id.startsWith(prefix)) return '\0' + id;
        },
        load(id) {
            if (!id.startsWith('\0' + prefix)) return;
            const specifier = id.slice(prefix.length + 1);
            if (!pluginHostModules.includes(specifier)) return;
            const source = JSON.stringify(specifier);
            if (specifier.startsWith('@datavisool/')) return `export * from ${source};`;
            // React 18 publishes CommonJS. An explicit list also exposes named imports in native ESM.
            const names = Object.keys(require(specifier));
            return `import api from ${source}; export default api;\n` +
                names.map(name => `export const ${name} = api[${JSON.stringify(name)}];`).join('\n');
        },
        buildStart() {
            if (config.command !== 'build') return;
            for (const name of pluginHostModules) {
                this.emitFile({
                    type: 'chunk', id: prefix + name, name: 'host-' + name.split('/').pop(), preserveSignature: 'strict',
                });
            }
        },
        transformIndexHtml(_html, ctx) {
            const imports = Object.fromEntries(pluginHostModules.map(name => {
                if (config.command === 'serve') return [name, config.base + '@id/__x00__' + prefix + name];
                const file = Object.values(ctx.bundle ?? {}).find(item =>
                    item.type === 'chunk' && item.facadeModuleId === '\0' + prefix + name);
                if (!file) throw new Error(`Missing host module facade for ${name}`);
                return [name, config.base + file.fileName];
            }));
            return [{tag: 'script', attrs: {type: 'importmap'}, children: JSON.stringify({imports}), injectTo: 'head-prepend'}];
        },
    };
}
