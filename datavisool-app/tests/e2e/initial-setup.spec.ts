/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test} from '@playwright/test';
import type {SetupStatus} from '../../src/plugins/initial-setup/setupStatus.ts';

test('first run keeps fields through edits and retries, then opens login in the chosen language', async ({page}) => {
    await page.addInitScript(() => {
        if (!localStorage.getItem('datavisool-i18n-locale')) localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
    });
    let status: SetupStatus = {status: 'setup_required'};
    let statusReads = 0;
    let submissions = 0;
    await page.route('**/api/setup/status', route => {
        statusReads += 1;
        return route.fulfill({json: status});
    });
    await page.route('**/api/setup/database/test', route => {
        expect(route.request().postDataJSON()).toMatchObject({type: 'mysql', port: 3306, password: '${DB_PASSWORD}'});
        return route.fulfill({json: {database: 'empty'}});
    });
    await page.route('**/api/setup/initialize', route => {
        expect(route.request().postDataJSON()).toMatchObject({adminPassword: 'first-admin-pass', database: {host: 'db.internal'}});
        submissions += 1;
        status = submissions === 1
            ? {status: 'setup_required', stage: 'saving_configuration', error: 'configuration_write_failed'}
            : {status: 'ready'};
        return route.fulfill({status: 202, json: {status: 'initializing'}});
    });

    await page.goto('/');
    await expect(page.getByRole('heading', {name: '选择语言'})).toBeVisible();
    await expect(page.getByRole('img', {name: 'DataVisool'})).toBeVisible();
    expect(statusReads).toBe(1);
    await page.getByRole('radio', {name: 'English'}).check();
    await page.getByRole('button', {name: 'Next'}).click();
    await page.getByLabel('Host', {exact: true}).fill('localhost');
    await page.getByLabel('Database name', {exact: true}).fill('datavisool');
    await page.getByLabel('Database username').fill('datavisool');
    await page.getByLabel('Database password', {exact: true}).fill('${DB_PASSWORD}');
    await page.getByRole('button', {name: 'Show', exact: true}).click();
    await expect(page.getByLabel('Database password', {exact: true})).toHaveAttribute('type', 'text');
    await page.getByRole('button', {name: 'Hide', exact: true}).click();
    await page.getByRole('button', {name: 'Test connection', exact: true}).click();
    await expect(page.getByRole('button', {name: 'Next'})).toBeEnabled();
    await page.getByLabel('Host', {exact: true}).fill('db.internal');
    await expect(page.getByRole('button', {name: 'Next'})).toBeDisabled();
    await page.getByRole('button', {name: 'Test connection', exact: true}).click();
    await page.getByRole('button', {name: 'Next'}).click();
    await expect(page.getByLabel('Administrator username')).toHaveValue('admin');
    await page.getByLabel('Initial password').fill('first-admin-pass');
    await page.getByLabel('Confirm password').fill('different');
    await page.getByRole('button', {name: 'Next'}).click();
    await expect(page.getByText('The passwords do not match.')).toBeVisible();
    await page.getByLabel('Confirm password').fill('first-admin-pass');
    await page.getByRole('button', {name: 'Next'}).click();
    await expect(page.getByText('db.internal')).toBeVisible();
    await expect(page.getByText('${DB_PASSWORD}', {exact: true})).toHaveCount(0);
    await expect(page.getByText('first-admin-pass', {exact: true})).toHaveCount(0);
    await page.getByRole('button', {name: 'Start initialization'}).click();
    await expect(page.getByRole('alert')).toContainText('Could not save config/application.yml');
    await page.getByRole('button', {name: 'Retry'}).click();
    await expect(page).toHaveURL('/login');
    await expect(page.getByRole('heading', {name: 'Sign in to the console'})).toBeVisible();
    expect(submissions).toBe(2);
    await expect.poll(() => statusReads).toBe(4);
});

test('an existing database uses its administrator and selecting PostgreSQL picks port 5432', async ({page}) => {
    await page.addInitScript(() => localStorage.setItem('datavisool-i18n-locale', 'en-US'));
    await page.route('**/api/setup/status', route => route.fulfill({json: {status: 'setup_required'}}));
    await page.route('**/api/setup/database/test', route => {
        expect(route.request().postDataJSON()).toMatchObject({type: 'postgresql', port: 5432});
        return route.fulfill({json: {database: 'existing'}});
    });
    await page.goto('/');
    await page.getByRole('button', {name: 'Next'}).click();
    await page.getByRole('radio', {name: 'PostgreSQL'}).check();
    await expect(page.getByLabel('Port', {exact: true})).toHaveValue('5432');
    await page.getByLabel('Host', {exact: true}).fill('db.internal');
    await page.getByLabel('Database name', {exact: true}).fill('datavisool');
    await page.getByLabel('Database username').fill('datavisool');
    await page.getByRole('button', {name: 'Test connection'}).click();
    await page.getByRole('button', {name: 'Next'}).click();
    await expect(page.getByText('Keep the existing administrator account')).toBeVisible();
    await expect(page.getByLabel('Initial password')).toHaveCount(0);
});

test('SQL Server defaults to certificate verification and retests when the server changes', async ({page}) => {
    await page.addInitScript(() => localStorage.setItem('datavisool-i18n-locale', 'en-US'));
    await page.route('**/api/setup/status', route => route.fulfill({json: {status: 'setup_required'}}));
    await page.route('**/api/setup/database/test', route => {
        expect(route.request().postDataJSON()).toMatchObject({type: 'sqlserver', port: 1433, trustServerCertificate: true});
        return route.fulfill({json: {database: 'empty'}});
    });
    await page.goto('/');
    const next = page.getByRole('button', {name: 'Next'});
    await next.click();
    await page.getByRole('radio', {name: 'SQL Server'}).check();
    const trust = page.getByRole('checkbox', {name: /Skip server certificate/});
    await expect(trust).not.toBeChecked();
    await expect(page.getByLabel('Port', {exact: true})).toHaveValue('1433');
    const host = page.getByLabel('Host', {exact: true});
    await host.fill('test.local');
    await page.getByLabel('Database name', {exact: true}).fill('datavisool');
    await page.getByLabel('Database username').fill('datavisool');
    await trust.check();
    await page.getByRole('button', {name: 'Test connection'}).click();
    await expect(next).toBeEnabled();
    await host.fill('prod.local');
    await expect(trust).not.toBeChecked();
    await expect(next).toBeDisabled();
    await page.getByRole('radio', {name: 'MySQL'}).check();
    await expect(trust).toHaveCount(0);
    await expect(page.getByLabel('Port', {exact: true})).toHaveValue('3306');
});

test('a startup failure keeps the normal application and the setup form closed', async ({page}) => {
    await page.addInitScript(() => localStorage.setItem('datavisool-i18n-locale', 'en-US'));
    await page.route('**/api/setup/status', route => route.fulfill({
        status: 503,
        json: {status: 'startup_failed', error: 'missing_environment_variable', detail: 'DB_PASSWORD'},
    }));
    await page.goto('/home/console');
    await expect(page.getByRole('heading', {name: 'DataVisool failed to start'})).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('DB_PASSWORD');
    await expect(page.getByRole('button', {name: 'Reload'})).toBeVisible();
    await expect(page.getByRole('heading', {name: 'Choose a language'})).toHaveCount(0);
});
