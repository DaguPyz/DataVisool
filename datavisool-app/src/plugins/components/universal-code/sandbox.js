/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
/* Loaded as text inside an opaque-origin iframe. Never execute this module in the designer. */
(() => {
    function connect(event) {
        if (event.source !== parent || event.data !== 'universal-code' || !event.ports[0]) return;
        window.removeEventListener('message', connect);
        const port = event.ports[0];
        const container = document.getElementById('root');
        const libs = Object.create(null);
        const dataListeners = new Set();
        const resizeListeners = new Set();
        const destroyListeners = new Set();
        const actions = new Map();
        const pending = [];
        let data, program;
        let ready = false;
        let preview = false;
        let disposed = false;
        function log(message) {
            if (preview && !disposed) port.postMessage({type: 'log', message: message.slice(0, 4096)});
        }
        function inspect(value) {
            if (typeof value === 'string') return value;
            try { return JSON.stringify(value) ?? String(value); }
            catch { return '[无法序列化]'; }
        }
        const fail = error => {
            if (!disposed) port.postMessage({type: 'error', message: String(error?.message || error)});
        };
        window.addEventListener('error', e => fail(e.message || '脚本执行失败'));
        window.addEventListener('unhandledrejection', e => fail(e.reason));
        function call(callback, value) {
            try { Promise.resolve(callback(value)).catch(fail); }
            catch (error) { fail(error); }
        }
        function listen(listeners, callback) {
            if (typeof callback !== 'function') throw new Error('请传入回调函数');
            listeners.add(callback);
            return () => listeners.delete(callback);
        }
        const ctx = {
            container, libs,
            getData: () => data,
            onDataChange(callback) {
                const off = listen(dataListeners, callback);
                if (data !== undefined) call(callback, data);
                return off;
            },
            onResize: callback => listen(resizeListeners, callback),
            onDestroy: callback => listen(destroyListeners, callback),
            on(name, callback) {
                const action = program.actions.find(item => item.name === name);
                if (!action) throw new Error('请先在蓝图接口中声明输入动作 “' + name + '”');
                if (!actions.has(action.id)) actions.set(action.id, new Set());
                return listen(actions.get(action.id), callback);
            },
            emit(name, value) {
                const output = program.events.find(item => item.name === name);
                if (!output) throw new Error('请先在蓝图接口中声明输出事件 “' + name + '”');
                if (!disposed) port.postMessage({type: 'emit', id: output.id, value});
            },
        };
        const observer = new ResizeObserver(() => {
            const size = {width: container.clientWidth, height: container.clientHeight};
            resizeListeners.forEach(fn => call(fn, size));
        });
        function destroy() {
            if (disposed) return;
            disposed = true;
            observer.disconnect();
            destroyListeners.forEach(fn => call(fn));
            port.close();
        }
        window.addEventListener('pagehide', destroy, {once: true});
        async function load(dep) {
            const tag = document.createElement('script');
            if (dep.url) {
                await new Promise((resolve, reject) => {
                    tag.onload = resolve;
                    tag.onerror = () => reject(new Error('无法加载脚本 ' + dep.name));
                    tag.referrerPolicy = 'no-referrer';
                    tag.crossOrigin = 'anonymous';
                    tag.src = dep.url;
                    document.head.appendChild(tag);
                });
            } else {
                tag.textContent = dep.script;
                document.head.appendChild(tag);
            }
            tag.remove();
            if (window[dep.name] == null) throw new Error('脚本未导出全局变量 ' + dep.name);
            libs[dep.name] = window[dep.name];
            log(dep.name + ' 已加载');
        }
        async function start() {
            for (const dep of program.dependencies) {
                await load(dep);
                if (disposed) return;
            }
            const style = document.createElement('style');
            style.textContent = program.css;
            document.head.appendChild(style);
            container.innerHTML = program.html;
            observer.observe(container);
            const script = document.createElement('script');
            window.ctx = ctx;
            script.textContent = 'window.__codeRun = (async function(ctx){\n' + program.javascript
                + '\n})(window.ctx);\n//# sourceURL=component.js';
            document.body.appendChild(script);
            script.remove();
            await window.__codeRun;
            if (disposed) return;
            ready = true;
            port.postMessage({type: 'ready'});
            for (const {id, value} of pending) dispatch(id, value);
            pending.length = 0;
        }
        function dispatch(id, value) {
            if (preview && !actions.get(id)?.size) log('当前代码未监听此输入动作');
            actions.get(id)?.forEach(fn => call(fn, value));
        }
        port.onmessage = ({data: message}) => {
            if (disposed) return;
            if (message.type === 'start' && !program) {
                program = message.program;
                preview = message.preview === true;
                if (preview) {
                    for (const method of ['log', 'info', 'warn', 'error']) {
                        const original = console[method].bind(console);
                        console[method] = (...args) => {
                            original(...args);
                            log(args.map(inspect).join(' '));
                        };
                    }
                }
                data = message.value;
                start().catch(fail);
            } else if (message.type === 'data') {
                data = message.value;
                dataListeners.forEach(fn => call(fn, data));
            } else if (message.type === 'action') {
                if (ready) dispatch(message.id, message.value);
                else if (pending.length < 256) pending.push(message);
                else fail('组件尚未就绪，等待执行的动作过多');
            }
        };
    }
    window.addEventListener('message', connect);
})();
