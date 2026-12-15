/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import runner from './sandbox.js?raw';
import {type Dependency, type Program, scriptUrl, validate} from './model.ts';

async function resolveLibrary(dep: Dependency) {
    const {name} = dep;
    if (dep.source === 'file' || (dep.source === 'resource' && dep.script)) return {name, script: dep.script};
    if (dep.source !== 'builtin') return {name, url: scriptUrl(dep)};
    // Import the browser builds as text. The designer must never execute a component library.
    const asset = name === 'echarts'
        ? await import('echarts/dist/echarts.min.js?raw')
        : await import('@antv/g2plot/dist/g2plot.min.js?raw');
    return {name, script: asset.default};
}

function shell(dependencies: Dependency[]) {
    const origins = new Set(dependencies.filter(dep => dep.source === 'url' || (dep.source === 'resource' && !dep.script))
        .map(dep => new URL(scriptUrl(dep)).origin));
    const policy = "default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; "
        + "img-src data: blob: https: http:; font-src data:; script-src 'unsafe-inline' " + [...origins].join(' ');
    return `<!doctype html><html><head><meta charset="utf-8">
        <meta http-equiv="Content-Security-Policy" content="${policy}">
        <meta name="referrer" content="no-referrer">
        <style>html{color-scheme:dark}html,body,#root{width:100%;height:100%;margin:0}body{color:white;font:14px system-ui;overflow:hidden}
        *{box-sizing:border-box}</style></head>
        <body><div id="root"></div><script>${runner}</script></body></html>`;
}

export interface PreviewObserver {
    ready(): void;
    log(text: string): void;
}

export function mountSandbox(host: HTMLElement, code: Program, initial: unknown,
                             emit: (id: string, data: unknown) => void, report: (message: string) => void,
                             preview?: PreviewObserver) {
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.title = '万能代码组件';
    frame.referrerPolicy = 'no-referrer';
    frame.style.cssText = 'display:block;width:100%;height:100%;border:0;color-scheme:dark';
    const {port1, port2} = new MessageChannel();
    let active = true;
    let started = false;
    let latest = initial;
    const pending: {type: 'action'; id: string; value: unknown}[] = [];
    const timeout = window.setTimeout(() => fail('组件加载超时，请检查依赖地址或代码'), 30000);

    function fail(error: unknown) {
        window.clearTimeout(timeout);
        if (active) report(error instanceof Error ? error.message : String(error));
    }
    function send(message: unknown) {
        if (!active) return;
        try { port1.postMessage(message); }
        catch (error) { fail(error); }
    }
    port1.onmessage = ({data}) => {
        if (!active) return;
        if (data?.type === 'ready') {
            window.clearTimeout(timeout);
            preview?.ready();
        }
        else if (data?.type === 'log' && typeof data.message === 'string') preview?.log(data.message);
        else if (data?.type === 'error') fail(data.message);
        else if (data?.type === 'emit' && code.events.some(event => event.id === data.id))
            emit(data.id, data.value);
    };
    async function start() {
        validate(code);
        const loaded = new Promise<void>(resolve => frame.addEventListener('load', () => resolve(), {once: true}));
        frame.srcdoc = shell(code.dependencies);
        host.appendChild(frame);
        const [dependencies] = await Promise.all([Promise.all(code.dependencies.map(resolveLibrary)), loaded]);
        if (!active || !frame.contentWindow) return;
        // Only this private channel receives data. A later navigation cannot reconnect to the host.
        frame.contentWindow.postMessage('universal-code', '*', [port2]);
        send({type: 'start', preview: Boolean(preview), program: {
            html: code.html, css: code.css, javascript: code.javascript,
            actions: code.actions, events: code.events, dependencies,
        }, value: latest});
        started = true;
        for (const action of pending) send(action);
        pending.length = 0;
    }
    void start().catch(fail);
    return {
        changeData(value: unknown) {
            latest = value;
            if (started) send({type: 'data', value});
        },
        runAction(id: string, value: unknown) {
            if (started) send({type: 'action', id, value});
            else if (pending.length < 256) pending.push({type: 'action', id, value});
            else fail('组件尚未就绪，等待执行的动作过多');
        },
        destroy() {
            active = false;
            window.clearTimeout(timeout);
            port1.close();
            if (!started) port2.close();
            frame.remove();
        },
    };
}
