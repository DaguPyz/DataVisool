/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {defineConfig, devices} from '@playwright/test';

const workerSetting = process.env.DATAVISOOL_E2E_WORKERS;
if (workerSetting !== undefined && (!/^[1-9]\d*$/.test(workerSetting) || !Number.isSafeInteger(Number(workerSetting)))) {
    throw new Error('DATAVISOOL_E2E_WORKERS must be a positive integer.');
}
const deployedApp = process.env.DATAVISOOL_E2E_APP_URL;
if (deployedApp !== undefined && !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(deployedApp)) {
    throw new Error('DATAVISOOL_E2E_APP_URL must point to a local test deployment.');
}
if (deployedApp && process.env.DATAVISOOL_E2E_ALLOW_WRITES === 'isolated'
    && deployedApp !== process.env.DATAVISOOL_SERVER_DEV_TARGET) {
    throw new Error('A deployed app with write tests must be the configured isolated backend.');
}
const engine = process.env.DATAVISOOL_E2E_ENGINE ?? 'chromium';
if (engine !== 'chromium' && engine !== 'firefox' && engine !== 'webkit') {
    throw new Error('DATAVISOOL_E2E_ENGINE must be chromium, firefox or webkit.');
}

const browser = {
    chromium: {...devices['Desktop Chrome'], channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || 'chromium'},
    firefox: devices['Desktop Firefox'],
    webkit: devices['Desktop Safari'],
}[engine];

export default defineConfig({
    testDir: './tests/e2e',
    workers: workerSetting === undefined ? undefined : Number(workerSetting),
    forbidOnly: !!process.env.CI,
    use: {
        headless: true,
        baseURL: deployedApp ?? 'http://127.0.0.1:4179',
        trace: 'retain-on-failure',
    },
    projects: [{name: engine, use: browser}],
    webServer: deployedApp ? undefined : {
        command: 'pnpm run prepare:workspace && pnpm exec vite --config tests/vite.config.ts --host 127.0.0.1 --port 4179 --strictPort',
        url: 'http://127.0.0.1:4179/login',
        reuseExistingServer: false,
        timeout: 120_000,
    },
});
