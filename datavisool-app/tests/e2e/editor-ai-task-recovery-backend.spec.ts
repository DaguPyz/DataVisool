/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {randomUUID} from 'node:crypto';
import {expect, test, type Page, type Response} from '@playwright/test';
import {editor, isolatedMysqlQuery, layers, localMysqlEnabled, login, open, publishProject, releaseUrl, renderedLayer, save, setup} from './editor-dock/support';
import {startAiRestartApp} from './fixtures/ai-restart-app';
import {listenHttp} from './fixtures/local-transports';
import {responseData} from './fixtures/project-transfer';

type Project = Awaited<ReturnType<typeof editor>>;
type ModelMessage = {
    role: string;
    content?: string;
    tool_call_id?: string;
    tool_calls?: Array<{id: string; function: {name: string}}>;
};
type ModelRequest = {model: string; messages: ModelMessage[]};
type ModelStep = (emit: (delta: object, finishReason?: string) => void, request: ModelRequest) => void | Promise<void>;

type TaskScope = {projectId: string; threadId: string; turnId: string; runId: string; requestId: string};
type Task = TaskScope & {runStatus: string};
type Turn = TaskScope & {
    status: string;
    inputText: string;
    usage: {modelCalls: number; toolCalls: number};
    limits: {maxModelCalls: number; callBudgetEnabled: boolean};
    checkpointVersion: number;
    recoverable: boolean;
};

const aiPanel = (page: Page) => page.locator('.ai-driven-card');
const historyPanel = (page: Page) => page.getByRole('complementary', {name: 'AI 历史记录'});
const matchedResponse = (response: Response, path: string) => new URL(response.url()).pathname === `/api/aiDriven/${path}`;

setup();

async function modelServer(steps: ModelStep[]) {
    const requests: ModelRequest[] = [];
    const errors: unknown[] = [];
    const service = await listenHttp((request, response) => {
        if (request.method !== 'POST' || request.url !== '/v1/chat/completions') {
            response.writeHead(404).end();
            return;
        }
        const respond = async () => {
            const chunks: Buffer[] = [];
            for await (const chunk of request) chunks.push(chunk);
            const payload: ModelRequest = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            const step = steps[requests.length];
            requests.push(payload);
            if (!step) {
                response.writeHead(500).end('Unexpected model request');
                return;
            }
            const id = `mock-${requests.length}`;
            response.writeHead(200, {'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache'});
            await step((delta, finishReason) => {
                if (response.destroyed) return;
                response.write(`data: ${JSON.stringify({
                    id, object: 'chat.completion.chunk', model: payload.model,
                    choices: [{index: 0, delta, finish_reason: finishReason ?? null}],
                    ...(finishReason ? {usage: {prompt_tokens: 3, completion_tokens: 2, total_tokens: 5}} : {}),
                })}\n\n`);
            }, payload);
            response.end('data: [DONE]\n\n');
        };
        void respond().catch(error => {
            errors.push(error);
            response.destroy();
        });
    });
    return {...service, requests, errors};
}

async function configureModel(page: Page, project: Project, origin: string) {
    const name = `任务恢复-${randomUUID()}`;
    const id = await responseData<string>(await page.request.post('/api/aiModel/create', {
        headers: project.headers,
        data: {name, provider: 'deepseek', baseUrl: `${origin}/v1`, apiKey: 'synthetic-local-key', enabled: 1, isDefault: 0},
    }));
    return {id, name};
}

async function selectModel(page: Page, name: string) {
    await open(page, 'AI驱动');
    const modelConfig = aiPanel(page).getByRole('combobox').first();
    await modelConfig.click();
    await page.getByRole('option', {name: new RegExp(name)}).click({timeout: 10_000});
    await expect(modelConfig).toContainText(name);
}

async function sendTask(page: Page, requirement: string) {
    await aiPanel(page).getByPlaceholder('请输入需求').fill(requirement);
    await aiPanel(page).getByRole('button', {name: '发送', exact: true}).click();
}

async function readTurn(page: Page, project: Project, scope: TaskScope) {
    return responseData<Turn>(await page.request.post('/api/aiDriven/turn/read', {
        headers: project.headers, data: {projectId: project.id, turnId: scope.turnId},
    }));
}

async function openOnlyTurn(page: Page, requirement: string) {
    await aiPanel(page).getByRole('button', {name: 'AI 历史记录'}).click();
    const history = historyPanel(page);
    const thread = history.locator('.ai-driven-history-thread-item');
    await expect(thread).toHaveCount(1);
    await thread.click();
    const turn = history.locator('.ai-driven-history-turn');
    await expect(turn).toHaveCount(1);
    const toggle = turn.getByRole('button', {name: new RegExp(requirement)});
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    return turn;
}

test('AI 提交响应丢失后找回原任务，浏览器刷新后接续同一次运行', async ({page}) => {
    const requirement = '请返回刷新恢复的确认文字';
    const firstText = '模型已经开始执行';
    const restText = '，刷新后收到最终结果';
    const project = await editor(page);
    let finishModel!: () => void;
    const finishGate = new Promise<void>(resolve => {finishModel = resolve;});
    const model = await modelServer([async emit => {
        emit({role: 'assistant', content: firstText});
        await finishGate;
        emit({content: restText});
        emit({}, 'stop');
    }]);
    const admissions: Array<{body: unknown; accepted: Task}> = [];
    let modelId: string | undefined;
    try {
        const configuration = await configureModel(page, project, model.origin);
        modelId = configuration.id;
        await selectModel(page, configuration.name);
        await page.route('**/api/aiDriven/task/submit', async route => {
            // The real server accepts both requests. Only their responses to this browser are lost.
            const response = await route.fetch();
            admissions.push({body: route.request().postDataJSON(), accepted: await responseData<Task>(response)});
            await route.abort('failed');
        });
        const recovered = page.waitForResponse(response => matchedResponse(response, 'task/status'), {timeout: 20_000});
        await sendTask(page, requirement);
        const active = await responseData<Task>(await recovered);
        const scope = {projectId: project.id, threadId: active.threadId, turnId: active.turnId, runId: active.runId, requestId: active.requestId};
        expect(admissions).toHaveLength(2);
        expect(admissions[0].body).toEqual(admissions[1].body);
        expect(admissions.map(attempt => attempt.accepted)).toEqual([
            expect.objectContaining(scope), expect.objectContaining(scope),
        ]);
        await expect.poll(() => model.requests.length, {timeout: 15_000}).toBe(1);
        await expect(aiPanel(page).getByRole('button', {name: '停止', exact: true})).toBeVisible();

        await page.reload();
        await expect(page.locator('#designer-ds-content')).toBeVisible();
        const restored = page.waitForResponse(response => matchedResponse(response, 'task/status'), {timeout: 15_000});
        await open(page, 'AI驱动');
        expect(await responseData<Task>(await restored)).toMatchObject({...scope, runStatus: 'running'});
        await expect(aiPanel(page).getByRole('button', {name: '停止', exact: true})).toBeVisible();
        expect(admissions).toHaveLength(2);
        finishModel();
        await expect.poll(async () => (await readTurn(page, project, scope)).status, {timeout: 15_000}).toBe('completed');
        await expect(aiPanel(page).getByRole('button', {name: '停止', exact: true})).toHaveCount(0);
        const turn = await openOnlyTurn(page, requirement);
        await expect(turn.getByText(`${firstText}${restText}`, {exact: true})).toHaveCount(1);
        expect(await readTurn(page, project, scope)).toMatchObject({...scope, inputText: requirement, usage: {modelCalls: 1}});
        expect(admissions).toHaveLength(2);
        expect(model.requests).toHaveLength(1);
    } finally {
        finishModel();
        await model.close();
        if (modelId) await page.request.post('/api/aiModel/batchDel', {headers: project.headers, data: [modelId]});
    }
});

test('AI 服务进程重启后从已持久化的检查点继续，确认并发布原画布', async ({page, browser, baseURL}, testInfo) => {
    const jar = process.env.DATAVISOOL_TEST_AI_RESTART_JAR;
    test.skip(!localMysqlEnabled || !jar, '需要独立 MySQL 和打包的应用 JAR');
    test.setTimeout(200_000);
    const sql = isolatedMysqlQuery();
    expect(sql).toBeDefined();

    const requirement = '请在画布创建一个基础色块组件';
    const componentName = '服务重启后确认的色块';
    const finalText = '已确认使用恢复后的色块';
    const component = {id: 'restart-color', type: 'BaseColorBlock', name: componentName,
        x: 120, y: 140, width: 240, height: 100, useDefaultConfig: true};
    const tool = (kind: string, argumentsFor: (request: ModelRequest) => object): ModelStep => (emit, request) => {
        emit({role: 'assistant', tool_calls: [{index: 0, id: `restart-${kind}`, type: 'function',
            function: {name: kind, arguments: JSON.stringify(argumentsFor(request))}}]});
        emit({}, 'tool_calls');
    };
    const artifactReceipt = (request: ModelRequest, toolName: string, status: 'writing' | 'validated') => {
        const message = request.messages.filter(message => message.role === 'tool').at(-1);
        const receipt = JSON.parse(message?.content ?? '{}');
        expect(receipt).toMatchObject({toolName, status,
            result: {path: expect.any(String), workspaceRevision: expect.any(Number)}});
        return {path: receipt.result.path as string, expectedRevision: receipt.result.workspaceRevision as number};
    };
    let releaseAbortedModelCall!: () => void;
    const abortedModelCall = new Promise<void>(resolve => {releaseAbortedModelCall = resolve;});
    const model = await modelServer([
        tool('begin_canvas_artifact', () => ({toolName: 'create_canvas_components'})),
        tool('write_canvas_artifact', request => ({...artifactReceipt(request, 'begin_canvas_artifact', 'writing'),
            content: JSON.stringify({components: [component]})})),
        tool('validate_canvas_artifact', request => artifactReceipt(request, 'write_canvas_artifact', 'writing')),
        () => abortedModelCall,
        tool('create_canvas_components', request => artifactReceipt(request, 'validate_canvas_artifact', 'validated')),
        emit => {
            emit({role: 'assistant', content: finalText});
            emit({}, 'stop');
        },
    ]);
    let firstApp: Awaited<ReturnType<typeof startAiRestartApp>> | undefined;
    let restartedApp: typeof firstApp;
    let restoredPage: Page | undefined;
    let visitor: Page | undefined;
    try {
        firstApp = await startAiRestartApp(jar!, testInfo.outputPath('ai-before-restart.log'));
        const project = await editor(page);
        await open(page, '添加基础文本');
        await save(page);
        const originalLayers = await layers(page);
        expect(originalLayers).toHaveLength(1);
        expect(originalLayers[0].type).toBe('BaseText');

        const configuration = await configureModel(page, project, model.origin);
        await selectModel(page, configuration.name);
        const submitted = page.waitForResponse(response => matchedResponse(response, 'task/submit'));
        await sendTask(page, requirement);
        const submitResponse = await submitted;
        const initial = await responseData<Task>(submitResponse);
        const originalWorkspace = submitResponse.request().postDataJSON().context?.canvasSnapshot?.workspaceScope;
        expect(originalWorkspace).toEqual({rootId: project.id, activeId: project.id, nested: false, loopPath: []});
        await expect.poll(() => {
            expect(model.errors).toEqual([]);
            return model.requests.length;
        }, {timeout: 25_000}).toBe(4);
        const validated = artifactReceipt(model.requests[3], 'validate_canvas_artifact', 'validated');
        const beforeCrash = await readTurn(page, project, initial);
        expect(beforeCrash).toMatchObject({runId: initial.runId, status: 'running', usage: {toolCalls: 3}});
        expect(beforeCrash.checkpointVersion).toBeGreaterThan(0);
        expect(await layers(page)).toEqual(originalLayers);

        expect(await firstApp.stop('SIGKILL')).toBe('SIGKILL');
        releaseAbortedModelCall();
        await page.close();
        expect(initial.runId).toMatch(/^run-[a-f0-9-]+$/);
        expect(project.id).toMatch(/^\d+$/);
        // Advance only this exited worker's lease. The restarted app must detect and record the interruption.
        const now = Date.now();
        const expired = sql!(`UPDATE ai_agent_run r JOIN ai_agent_turn t ON r.turn_id = t.turn_id
JOIN ai_agent_thread h ON t.thread_id = h.thread_id SET r.lease_expires_at = ${now - 1000}
WHERE r.run_id = '${initial.runId}' AND h.project_id = '${project.id}' AND r.status = 'running'
  AND r.checkpoint_id IS NOT NULL AND r.lease_expires_at > ${now};
SELECT ROW_COUNT() AS expired_rows;`);
        expect(expired.toString().trim()).toBe('expired_rows\n1');

        restartedApp = await startAiRestartApp(jar!, testInfo.outputPath('ai-after-restart.log'));
        expect(restartedApp.pid).not.toBe(firstApp.pid);
        restoredPage = await browser.newPage({baseURL});
        const resumedProject = {id: project.id, headers: await login(restoredPage)};
        const restored = restoredPage;
        await restored.goto(`/designer?id=${project.id}`);
        await expect(restored.locator('#designer-ds-content')).toBeVisible();
        expect(await layers(restored)).toEqual(originalLayers);
        await expect.poll(async () => (await readTurn(restored, resumedProject, initial)).status,
            {timeout: 85_000, intervals: [1000, 2000, 3000]}).toBe('interrupted');
        const interrupted = await readTurn(restored, resumedProject, initial);
        expect(interrupted).toMatchObject({runId: initial.runId, recoverable: true,
            checkpointVersion: beforeCrash.checkpointVersion, usage: {toolCalls: 3}, workspaceScope: originalWorkspace});
        const events = await responseData<Array<{type: string; payload: object}>>(await restored.request.post('/api/aiDriven/task/events', {
            headers: resumedProject.headers,
            data: {projectId: project.id, threadId: initial.threadId, turnId: initial.turnId, runId: initial.runId, limit: 100},
        }));
        expect(events.filter(event => event.type === 'run.interrupted')).toEqual([expect.objectContaining({
            payload: {runId: initial.runId, reason: 'server_restart'},
        })]);
        expect(model.requests).toHaveLength(4);

        await open(restored, 'AI驱动');
        const turn = await openOnlyTurn(restored, requirement);
        await expect(turn.getByText('已中断', {exact: true})).toBeVisible();
        const resumption = restored.waitForResponse(response => matchedResponse(response, 'task/resume'));
        await turn.getByRole('button', {name: '继续此任务'}).click();
        const resumeResponse = await resumption;
        expect(resumeResponse.request().postDataJSON()).toMatchObject({projectId: project.id, threadId: initial.threadId,
            turnId: initial.turnId, previousRunId: initial.runId, expectedCheckpointVersion: beforeCrash.checkpointVersion,
            canvasSnapshot: {workspaceScope: originalWorkspace}});
        const resumed = await responseData<Task>(resumeResponse);
        expect(resumed).toMatchObject({threadId: initial.threadId, turnId: initial.turnId, requestId: initial.requestId});
        expect(resumed.runId).not.toBe(initial.runId);

        await historyPanel(restored).getByRole('button', {name: '关闭历史记录'}).click({timeout: 10_000});
        await expect(historyPanel(restored)).toHaveCount(0);
        const confirm = restored.getByRole('region', {name: '页面预览确认'}).getByRole('button', {name: '确认使用', exact: true});
        await expect(confirm).toBeVisible({timeout: 25_000});
        expect(model.requests).toHaveLength(5);
        expect(artifactReceipt(model.requests[4], 'validate_canvas_artifact', 'validated')).toEqual(validated);
        expect(await layers(restored)).toEqual(originalLayers);
        const receipt = restored.waitForResponse(response => matchedResponse(response, 'task/operation/complete')
            && response.request().postDataJSON()?.runId === resumed.runId, {timeout: 15_000});
        const [confirmed] = await Promise.all([receipt, confirm.click({timeout: 10_000})]);
        expect(await responseData(confirmed)).toMatchObject({status: 'applied'});
        await expect.poll(async () => (await readTurn(restored, resumedProject, resumed)).status,
            {timeout: 20_000}).toBe('completed');
        expect(await readTurn(restored, resumedProject, resumed)).toMatchObject({runId: resumed.runId, usage: {toolCalls: 4}});
        expect(model.requests).toHaveLength(6);
        await aiPanel(restored).getByRole('button', {name: 'AI 历史记录'}).click({timeout: 10_000});
        await expect(turn.getByText(finalText, {exact: true})).toHaveCount(1);
        const completedLayers = await layers(restored);
        expect(completedLayers).toHaveLength(2);
        expect(completedLayers).toEqual(expect.arrayContaining([
            expect.objectContaining(originalLayers[0]),
            expect.objectContaining({name: componentName, type: component.type,
                x: component.x, y: component.y, width: component.width, height: component.height}),
        ]));

        await save(restored);
        await restored.reload();
        await expect(restored.locator('#designer-ds-content')).toBeVisible();
        expect(await layers(restored)).toEqual(completedLayers);
        const release = await publishProject(restored);
        visitor = await browser.newPage({baseURL});
        await visitor.goto(releaseUrl(release));
        for (const layer of completedLayers)
            await expect(renderedLayer(visitor, '.datavisool-project-release', layer.id)).toBeVisible();
        const previousRun = await restored.request.post('/api/aiDriven/task/status', {
            headers: resumedProject.headers,
            data: {projectId: project.id, threadId: initial.threadId, turnId: initial.turnId, runId: initial.runId},
        });
        expect(await responseData<Task>(previousRun)).toMatchObject({runStatus: 'interrupted'});
    } finally {
        releaseAbortedModelCall();
        await Promise.all([model.close(), firstApp?.stop('SIGKILL'), restartedApp?.stop(), restoredPage?.close(), visitor?.close()]);
    }
});

test('AI 模型调用预算用尽后从历史增加累计上限，原任务继续且用量不清零', async ({page}) => {
    const requirement = '查看项目工作区后简短答复';
    const toolName = 'list_workspace_files';
    const toolCallId = 'workspace-read-before-pause';
    const finalText = '工作区检查已继续并完成';
    const project = await editor(page);
    const {settings} = await responseData<{settings: object}>(await page.request.get('/api/aiDriven/settings/get', {headers: project.headers}));
    let releaseFirstCall!: () => void;
    const firstCallGate = new Promise<void>(resolve => {releaseFirstCall = resolve;});
    const model = await modelServer([
        async emit => {
            await firstCallGate;
            emit({role: 'assistant', tool_calls: [{index: 0, id: toolCallId, type: 'function', function: {name: toolName, arguments: '{}'}}]});
            emit({}, 'tool_calls');
        },
        emit => {
            emit({role: 'assistant', content: finalText});
            emit({}, 'stop');
        },
    ]);
    let modelId: string | undefined;
    try {
        const configuration = await configureModel(page, project, model.origin);
        modelId = configuration.id;
        await selectModel(page, configuration.name);
        await aiPanel(page).getByRole('button', {name: 'AI 运行设置'}).click();
        const dialog = page.getByRole('dialog', {name: 'AI 运行设置'});
        const budget = dialog.getByRole('group', {name: '启用调用次数预算'}).getByRole('switch');
        if (await budget.getAttribute('aria-checked') === 'false') await budget.click();
        await expect(budget).toHaveAttribute('aria-checked', 'true');
        await dialog.locator('summary').click();
        const limit = dialog.getByRole('group', {name: '模型调用次数', exact: true}).getByRole('spinbutton');
        await limit.fill('1');
        await limit.blur();
        const saved = page.waitForResponse(response => matchedResponse(response, 'settings/save'));
        await dialog.getByRole('button', {name: '保存设置'}).click();
        expect(await responseData(await saved)).toMatchObject({execution: {callBudgetEnabled: true, maxModelCalls: 1}});

        const submitted = page.waitForResponse(response => matchedResponse(response, 'task/submit'));
        await sendTask(page, requirement);
        const submitResponse = await submitted;
        const initial = await responseData<Task>(submitResponse);
        const originalWorkspace = submitResponse.request().postDataJSON().context?.canvasSnapshot?.workspaceScope;
        expect(originalWorkspace).toEqual({rootId: project.id, activeId: project.id, nested: false, loopPath: []});
        await expect.poll(() => model.requests.length, {timeout: 15_000}).toBe(1);
        const runningTurn = await openOnlyTurn(page, requirement);
        await expect(runningTurn.getByText('执行中', {exact: true})).toBeVisible();
        releaseFirstCall();
        await expect.poll(async () => (await readTurn(page, project, initial)).status, {timeout: 15_000}).toBe('budget_exhausted');
        const paused = await readTurn(page, project, initial);
        expect(paused).toMatchObject({runId: initial.runId, limits: {maxModelCalls: 1, callBudgetEnabled: true},
            usage: {modelCalls: 1, toolCalls: 1}, recoverable: true, workspaceScope: originalWorkspace});
        await expect(runningTurn.getByRole('group', {name: '增加预算后继续'})).toBeVisible();
        expect(model.requests).toHaveLength(1);

        await page.reload();
        await open(page, 'AI驱动');
        const turn = await openOnlyTurn(page, requirement);
        await expect(turn.getByText('预算已用尽', {exact: true})).toBeVisible();
        const extension = turn.getByRole('group', {name: '增加预算后继续'});
        const ceiling = extension.getByRole('spinbutton', {name: '模型调用上限'});
        const continueTask = extension.getByRole('button', {name: '增加预算后继续'});
        const requests: unknown[] = [];
        page.on('request', request => {
            if (new URL(request.url()).pathname === '/api/aiDriven/task/resume') requests.push(request.postDataJSON());
        });
        await ceiling.fill('1');
        await continueTask.click();
        await expect(extension.getByRole('alert')).toHaveText('新的累计预算必须为整数且高于当前上限和已用量');
        expect(requests).toHaveLength(0);

        await ceiling.fill('2');
        const resumedResponse = page.waitForResponse(response => matchedResponse(response, 'task/resume'));
        await continueTask.click();
        const resumed = await responseData<Task>(await resumedResponse);
        expect(requests).toEqual([expect.objectContaining({projectId: project.id, threadId: initial.threadId,
            turnId: initial.turnId, previousRunId: initial.runId, expectedCheckpointVersion: paused.checkpointVersion,
            budgetExtension: {maxModelCalls: 2}, canvasSnapshot: expect.objectContaining({workspaceScope: originalWorkspace})})]);
        expect(resumed).toMatchObject({threadId: initial.threadId, turnId: initial.turnId, requestId: initial.requestId});
        expect(resumed.runId).not.toBe(initial.runId);
        await expect.poll(async () => (await readTurn(page, project, initial)).status, {timeout: 15_000}).toBe('completed');
        expect(await readTurn(page, project, initial)).toMatchObject({runId: resumed.runId,
            limits: {maxModelCalls: 2}, usage: {modelCalls: 2, toolCalls: 1}, inputText: requirement});
        const previousRun = await page.request.post('/api/aiDriven/task/status', {
            headers: project.headers,
            data: {projectId: project.id, threadId: initial.threadId, turnId: initial.turnId, runId: initial.runId},
        });
        expect(await responseData<Task>(previousRun)).toMatchObject({runId: initial.runId, runStatus: 'budget_exhausted'});
        expect(model.requests).toHaveLength(2);
        const continuedMessages = model.requests[1].messages;
        const toolResults = continuedMessages.filter(message => message.role === 'tool');
        expect(toolResults).toHaveLength(1);
        expect(continuedMessages.flatMap(message => message.tool_calls ?? [])).toEqual([expect.objectContaining({
            id: toolResults[0].tool_call_id, function: expect.objectContaining({name: toolName}),
        })]);
        expect(JSON.parse(toolResults[0].content ?? '{}')).toMatchObject({toolName, status: 'completed',
            result: {guard: {actualExecutionCount: 1}}});
        await expect(turn.getByText(finalText, {exact: true})).toHaveCount(1);
        await expect(historyPanel(page).locator('.ai-driven-history-turn')).toHaveCount(1);
    } finally {
        releaseFirstCall();
        await model.close();
        await responseData(await page.request.post('/api/aiDriven/settings/save', {headers: project.headers, data: settings}));
        if (modelId) await page.request.post('/api/aiModel/batchDel', {headers: project.headers, data: [modelId]});
    }
});
