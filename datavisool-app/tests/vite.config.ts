/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {defineConfig} from 'vite';
import development from '../vite.dev.config.ts';

export default defineConfig({
    ...development,
    plugins: [...(development.plugins ?? []), {
        name: 'mock-application-status',
        configureServer(server) {
            if (process.env.DATAVISOOL_SERVER_DEV_TARGET) return;
            // Browser tests that mock business APIs do not need a running database or Java process.
            server.middlewares.use('/api/setup/status', (_request, response) => {
                response.setHeader('Content-Type', 'application/json');
                response.end(JSON.stringify({status: 'ready'}));
            });
        }
    }],
});
