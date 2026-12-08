/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {execFile} from 'node:child_process';
import {createHash, X509Certificate} from 'node:crypto';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {promisify} from 'node:util';

const run = promisify(execFile);

export async function loopbackCertificate() {
    const directory = await mkdtemp(path.join(tmpdir(), 'datavisool-tls-e2e-'));
    const keyFile = path.join(directory, 'key.pem');
    const certFile = path.join(directory, 'cert.pem');
    try {
        await run('openssl', [
            'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2',
            '-subj', '/CN=DataVisool local test', '-addext', 'subjectAltName=IP:127.0.0.1,DNS:localhost',
            '-addext', 'extendedKeyUsage=serverAuth', '-keyout', keyFile, '-out', certFile,
        ]);
        const [key, cert] = await Promise.all([readFile(keyFile, 'utf8'), readFile(certFile, 'utf8')]);
        const publicKey = new X509Certificate(cert).publicKey.export({type: 'spki', format: 'der'});
        return {key, cert, spki: createHash('sha256').update(publicKey).digest('base64')};
    } finally {
        await rm(directory, {recursive: true, force: true});
    }
}
