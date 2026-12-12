/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {validatePluginZip} from '../../datavisool-cli/bin/validate-plugin.mjs';

const cli = new URL('../../datavisool-cli/bin/index.js', import.meta.url);
const {zipSync} = createRequire(cli)('fflate');
const fixture = new URL('./fixtures/plugin-package/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('sales-chart/manifest.json', fixture)));
const sample = {};
for (const name of await readdir(new URL('sales-chart/esm/', fixture))) {
    sample['esm/' + name] = await readFile(new URL('sales-chart/esm/' + name, fixture));
}
for (const spec of JSON.parse(await readFile(new URL('cases.json', fixture)))) {
    test(spec.name, async t => {
        const dir = await mkdtemp(join(tmpdir(), 'plugin-package-'));
        t.after(() => rm(dir, {recursive: true, force: true}));
        const expected = {...manifest, ...spec.manifest};
        const files = {...sample, 'manifest.json': Buffer.from(JSON.stringify(expected))};
        if (spec.source) files['esm/entry.js'] = Buffer.from(spec.source);
        for (const [path, source] of Object.entries(spec.extra ?? {})) files[path] = Buffer.from(source);
        delete files[spec.omit];
        const path = join(dir, 'plugin.zip');
        await writeFile(path, zipSync(files));
        if (spec.error) {
            await assert.rejects(validatePluginZip(path), error => error.message.includes(spec.error));
        } else {
            assert.deepEqual(await validatePluginZip(path), expected);
        }
        if (spec.name === 'sales-chart') {
            assert.match(execFileSync(process.execPath, [fileURLToPath(cli), 'plugin', 'validate', path], {encoding: 'utf8'}), /acme.sales-chart@1\.0\.0/);
        }
    });
}

for (const template of ['component', 'service', 'workbench', 'blank']) {
    test('create and package the ' + template + ' template with the current SDK', async t => {
        const dir = await mkdtemp(join(tmpdir(), 'plugin-template-'));
        t.after(() => rm(dir, {recursive: true, force: true}));
        const run = (cwd, ...args) => execFileSync(process.execPath, [fileURLToPath(cli), 'plugin', ...args], {cwd});
        const id = 'acme.' + template;
        run(dir, 'create', id, 'project', '--template', template);
        const project = join(dir, 'project');
        const created = JSON.parse(await readFile(join(project, 'manifest.json')));
        const pkg = JSON.parse(await readFile(join(project, 'package.json')));
        assert.equal(created.sdk, pkg.devDependencies['@datavisool/sdk']);
        run(project, 'build');
        const zip = join(project, 'dist', id + '-' + created.version + '.zip');
        assert.deepEqual(await validatePluginZip(zip), created);
    });
}
