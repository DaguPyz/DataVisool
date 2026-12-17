/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type APIRequestContext, type APIResponse} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {login, releaseUrl, setup} from './editor-dock/support';
import ProjectDataCodecUtil from '../../src/util/ProjectDataCodecUtil.ts';

setup();
const duration = Number(process.env.DATAVISOOL_E2E_SOAK_SECONDS ?? 0);
test.skip(duration === 0, '设置 DATAVISOOL_E2E_SOAK_SECONDS 启用持续回归');

const readerCount = 6;
const textId = 'soak-text';

function snapshot(label: string, revision: number) {
    const value = `${label} | ${revision}`;
    return {
        canvasManager: {width: 960 + revision % 200, height: 540, adaptationType: 'none'},
        layerManager: {
            layerHeader: textId,
            layerTail: textId,
            layerConfigs: {
                [textId]: {id: textId, type: 'BaseText', name: value, x: 20, y: 20, width: 800, height: 60, order: 1},
            },
            elemConfigs: {
                [textId]: {
                    base: {id: textId, type: 'BaseText', name: value},
                    style: {color: '#fff', fontSize: 22},
                    data: {sourceType: 'static', staticData: {value}, value},
                },
            },
        },
    };
}

async function responseData<T>(pending: Promise<APIResponse>, operation: string): Promise<T> {
    const response = await pending;
    try {
        expect(response.ok(), `${operation} HTTP ${response.status()}`).toBe(true);
        const body = await response.json();
        expect(body.code, operation).toBe(200);
        return body.data as T;
    } finally {
        await response.dispose();
    }
}

async function publish(
    client: APIRequestContext, headers: Record<string, string>, id: string, label: string, dataJson: string, initial = false,
) {
    const target = initial ? {} : await responseData<{mainReleaseId: string; contentRevision: number}>(
        client.get('/api/release/target/' + id, {headers}), '读取覆盖目标');
    return responseData<string>(client.post('/api/release/release', {headers, data: {
        ...target,
        projectId: id, releaseType: initial ? 'INCREMENT' : 'OVERWRITE', dependencies: [{id, name: label, projectJson: dataJson}],
    }}), '发布项目');
}

async function readSnapshot(client: APIRequestContext, id: string) {
    const response = await responseData<{dataJson: string}>(client.post('/api/release/getReleaseData', {data: {id}}), '访客读取发布');
    const {projectJson} = JSON.parse(response.dataJson) as {projectJson: string};
    return JSON.parse(ProjectDataCodecUtil.decompressIfNeeded(projectJson)) as ReturnType<typeof snapshot>;
}

function durations(samples: number[]) {
    const ordered = [...samples].sort((a, b) => a - b);
    if (!ordered.length) return {count: 0};
    return {
        count: ordered.length,
        p50Ms: Math.round(ordered[Math.ceil(ordered.length * 0.5) - 1]),
        p95Ms: Math.round(ordered[Math.ceil(ordered.length * 0.95) - 1]),
        maxMs: Math.round(ordered[ordered.length - 1]),
    };
}

test('持续覆盖发布两个项目时，并发访客始终读到归属正确的完整版本', async ({page, playwright, browser, baseURL}, info) => {
    expect(Number.isSafeInteger(duration) && duration > 0, '持续验证时间应为正整数秒').toBe(true);
    test.setTimeout(duration * 1000 + 120_000);
    const headers = await login(page);
    const projects = [];
    for (const suffix of ['甲', '乙']) {
        const label = `持续发布-${suffix}-${randomUUID()}`;
        const dataJson = JSON.stringify(snapshot(label, 0));
        const id = await responseData<string>(page.request.post('/api/project/create', {headers, data: {name: label, dataJson}}), '创建项目');
        expect(id).toMatch(/^\d+$/);
        const release = await publish(page.request, headers, id, label, dataJson, true);
        expect(release).toMatch(/^\d+$/);
        projects.push({id, label, release, committed: 0, writing: 0});
    }
    expect(projects[0].release).not.toBe(projects[1].release);

    const clients = await Promise.all(Array.from({length: readerCount}, () => playwright.request.newContext({baseURL})));
    const reads: number[] = [];
    const writes: number[] = [];
    const perReader = Array<number>(readerCount).fill(0);
    const startedAt = performance.now();
    const deadline = startedAt + duration * 1000;
    let aborted = false;
    const untilDeadline = async (operation: () => Promise<void>, interval: number) => {
        try {
            while (!aborted && performance.now() < deadline) {
                await operation();
                const remaining = deadline - performance.now();
                if (!aborted && remaining > 0) await delay(Math.min(interval, remaining));
            }
        } catch (error) {
            aborted = true;
            throw error;
        }
    };

    try {
        const outcomes = await Promise.allSettled([
            ...projects.map(project => untilDeadline(async () => {
                const started = performance.now();
                const revision = ++project.writing;
                const dataJson = JSON.stringify(snapshot(project.label, revision));
                expect(await responseData<boolean>(page.request.post('/api/project/update', {
                    headers, data: {id: project.id, dataJson},
                }), '保存项目')).toBe(true);
                expect(await publish(page.request, headers, project.id, project.label, dataJson)).toBe(project.release);
                project.committed = revision;
                writes.push(performance.now() - started);
            }, 1500)),
            ...clients.map((client, index) => untilDeadline(async () => {
                const project = projects[(index + perReader[index]) % projects.length];
                const minimum = project.committed;
                const started = performance.now();
                const published = await readSnapshot(client, project.release);
                reads.push(performance.now() - started);
                const text = published.layerManager.elemConfigs[textId].data.value;
                const prefix = `${project.label} | `;
                expect(text.startsWith(prefix)).toBe(true);
                const revision = Number(text.slice(prefix.length));
                expect(Number.isSafeInteger(revision)).toBe(true);
                expect(revision).toBeGreaterThanOrEqual(minimum);
                expect(revision).toBeLessThanOrEqual(project.writing);
                expect(published).toEqual(snapshot(project.label, revision));
                perReader[index]++;
            }, 350)),
        ]);
        await info.attach('并发发布与访问耗时', {contentType: 'application/json', body: JSON.stringify({
            durationSeconds: Math.round((performance.now() - startedAt) / 1000),
            readers: perReader,
            publications: projects.map(project => project.committed),
            read: durations(reads),
            saveAndPublish: durations(writes),
        })});
        const failure = outcomes.find(outcome => outcome.status === 'rejected');
        if (failure) throw failure.reason;
        expect(perReader.every(count => count > 1)).toBe(true);
        expect(projects.every(project => project.committed > 1)).toBe(true);
    } finally {
        await Promise.all(clients.map(client => client.dispose()));
    }

    const anonymous = await browser.newContext({baseURL});
    try {
        const visitor = await anonymous.newPage();
        for (const project of projects) {
            await visitor.goto(releaseUrl(project.release));
            await expect(visitor.locator('.datavisool-project-release')
                .getByText(`${project.label} | ${project.committed}`, {exact: true})).toBeVisible();
        }
    } finally {
        await anonymous.close();
    }
});
