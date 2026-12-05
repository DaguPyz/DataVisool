/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {readFile} from 'node:fs/promises';
import {unzipSync} from 'fflate';
import {validatePluginArchive} from '@datavisool/sdk/plugin-package/archive';

export async function validatePluginZip(path) {
    const bytes = await readFile(path);
    const paths = [];
    unzipSync(bytes, {filter(file) { paths.push(file.name); return false; }});
    const decode = new TextDecoder('utf-8', {fatal: true});
    return validatePluginArchive(paths, name => {
        const files = unzipSync(bytes, {filter(file) {
            if (file.name !== name) return false;
            if (file.originalSize > 16 * 1024 * 1024) throw new Error(`协议文本超过 16 MiB：${name}`);
            return true;
        }});
        return decode.decode(files[name]);
    });
}
