/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {PluginRuntimeStatus} from '@datavisool/sdk/plugin';
import type {PluginRegistrationHost} from '@datavisool/sdk/plugin/contracts/appPluginLoader';
import {loadPluginEntry} from '@datavisool/sdk/plugin-package';

interface DevelopmentState {
    address?: string;
    runtime?: PluginRuntimeStatus;
    stage: 'idle' | 'connecting' | 'building' | 'loading' | 'connected' | 'disconnecting';
    error?: string;
}

const loopback = ['127.0.0.1', 'localhost', '[::1]'];

/** One explicit browser-local connection. Only instances registered by this connection may be replaced. */
export class DevelopmentConnection {
    private source?: EventSource;
    private unwatch?: () => void;
    private owned?: string;
    private buildId?: string;
    private revision = 0;
    private changes = Promise.resolve();
    private state: DevelopmentState = {stage: 'idle'};
    private listeners = new Set<() => void>();

    constructor(private readonly host: PluginRegistrationHost, private readonly reportError: (message: string) => void) {}

    getSnapshot = () => this.state;
    subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => { this.listeners.delete(listener); };
    };

    private update(next: Partial<DevelopmentState>) {
        if (next.error && next.error !== this.state.error) this.reportError(next.error);
        this.state = {...this.state, ...next};
        for (const listener of this.listeners) listener();
    }

    private enqueue(operation: () => Promise<void>) {
        const result = this.changes.then(operation);
        this.changes = result.catch(() => {});
        return result;
    }

    connect(input: string) {
        if (this.source) return;
        try {
            const url = new URL(input);
            if (!loopback.includes(url.hostname) || !['http:', 'https:'].includes(url.protocol)
                || url.href !== url.origin + '/') throw Error();
            const source = new EventSource(url.origin + '/events');
            this.source = source;
            this.update({address: url.origin, stage: 'connecting', error: undefined});
            this.unwatch = this.host.subscribePluginStatus(() => {
                const runtime = this.owned ? this.host.getPluginStatus(this.owned) : undefined;
                if (runtime?.state === 'inactive') {
                    this.owned = undefined;
                    this.buildId = undefined;
                }
                if (runtime !== this.state.runtime) {
                    this.update(runtime?.state === 'failed' ? {runtime, error: String(runtime.error)} : {runtime});
                }
            });
            source.onerror = () => {
                if (this.source === source && this.state.stage !== 'disconnecting') this.update({
                    stage: 'connecting', error: '请检查开发服务、允许的应用源和浏览器本地网络权限，然后重新连接。',
                });
            };
            source.onmessage = event => {
                if (this.source !== source || this.state.stage === 'disconnecting') return;
                const revision = ++this.revision;
                void this.enqueue(async () => {
                    if (revision !== this.revision) return;
                    const build = JSON.parse(event.data);
                    if (build.state === 'error') throw new Error(build.message);
                    if (build.state === 'building') {
                        this.update({stage: 'building', error: undefined});
                        return;
                    }
                    const entry = new URL(build.entryUrl, url);
                    if (build.state !== 'ready' || typeof build.buildId !== 'string' || !build.buildId
                        || entry.origin !== url.origin || !entry.pathname.startsWith('/builds/' + build.buildId + '/')) {
                        throw new Error('开发服务返回了无效的构建地址。');
                    }
                    if (this.buildId !== build.buildId) {
                        this.update({stage: 'loading', error: undefined});
                        const plugin = await loadPluginEntry(build.manifest, entry.href);
                        if (revision !== this.revision) return;
                        const existing = this.host.getPluginStatus(plugin.id);
                        if (plugin.id !== this.owned && existing && existing.state !== 'inactive') {
                            throw new Error('插件 ID 已被占用：' + plugin.id);
                        }
                        await this.stopOwned();
                        if (this.source !== source) return;
                        try {
                            await this.host.registerPlugin(plugin);
                        } catch (error) {
                            if (this.host.getPluginStatus(plugin.id)?.state === 'failed') this.owned = plugin.id;
                            throw error;
                        }
                        this.owned = plugin.id;
                        this.buildId = build.buildId;
                    }
                    this.update({stage: 'connected', runtime: this.host.getPluginStatus(this.owned!), error: undefined});
                }).catch(error => {
                    if (revision === this.revision) this.update({stage: 'connected', error: String(error),
                        runtime: this.owned ? this.host.getPluginStatus(this.owned) : undefined});
                });
            };
        } catch {
            this.update({error: '请输入 CLI 输出的本机开发地址。'});
        }
    }

    private async stopOwned() {
        if (this.owned) {
            const current = this.host.getPluginStatus(this.owned);
            if (current && current.state !== 'inactive') await this.host.stopPlugin(this.owned);
        }
        this.owned = undefined;
        this.buildId = undefined;
    }

    disconnect() {
        if (!this.source || this.state.stage === 'disconnecting') return;
        ++this.revision;
        this.update({stage: 'disconnecting'});
        void this.enqueue(async () => {
            await this.stopOwned();
            this.close();
            this.update({stage: 'idle', address: undefined, runtime: undefined, error: undefined});
        }).catch(error => this.update({stage: 'connected', error: String(error)}));
    }

    /** During application shutdown Visloom itself withdraws the plugin; do not enqueue another stop. */
    close() {
        ++this.revision;
        this.source?.close();
        this.source = undefined;
        this.unwatch?.();
        this.unwatch = undefined;
    }
}
