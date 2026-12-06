/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {Plugin, PluginRuntimeStatus} from '@datavisool/sdk/plugin';
import type {AppPluginLoaderService, InstalledAppPlugin, PluginRegistrationHost} from '@datavisool/sdk/plugin/contracts/appPluginLoader';
import type {BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {loadPluginEntry} from '@datavisool/sdk/plugin-package';

type PackageEntry = Pick<InstalledAppPlugin, 'manifest' | 'entryUrl'>;
const path = '/api/app-plugins';
const endpoint = (id: string) => path + '/' + encodeURIComponent(id);
const asError = (cause: unknown) => cause instanceof Error ? cause : new Error(String(cause));
function upload(file: File) {
    const body = new FormData();
    body.append('file', file);
    return body;
}

/** C owns only the registrations it made from installation records. */
export class InstalledPlugins implements AppPluginLoaderService {
    private readonly owned = new Set<string>();
    private readonly entryErrors = new Map<string, Error>();
    private readonly registrationErrors = new Map<string, Error>();
    // The browser caches ESM imports, including failures. Reuse the successful retry URL on later activations.
    private readonly entryUrls = new Map<string, {canonical: string; loaded: string}>();
    private readonly runtimeListeners = new Set<() => void>();
    private readonly installationListeners = new Set<() => void>();
    private unwatch?: () => void;
    private queue = Promise.resolve();
    private readonly controller = new AbortController();
    private readonly options = {signal: this.controller.signal};

    constructor(private readonly host: PluginRegistrationHost, private readonly backend: BackendRequestService) {}

    getStartupPlugins = () => this.host.getStartupPlugins();
    listInstalled: AppPluginLoaderService['listInstalled'] = (options) => this.backend.getOrThrow<InstalledAppPlugin[]>(path, {
        ...options,
        signal: options?.signal
            ? AbortSignal.any([this.controller.signal, options.signal])
            : this.controller.signal,
    });
    getEntryError = (id: string) => this.entryErrors.get(id);
    getRegistrationError = (id: string) => this.registrationErrors.get(id);
    getRuntimeStatus = (id: string, source: 'builtin' | 'installed') =>
        source === 'builtin' || this.owned.has(id) ? this.host.getPluginStatus(id) : undefined;

    private observeHost() {
        this.unwatch ??= this.host.subscribePluginStatus(() => {
            for (const id of this.owned) {
                if (this.host.getPluginStatus(id)?.state === 'inactive') this.owned.delete(id);
            }
            this.notifyRuntime();
        });
    }

    private notifyRuntime() { for (const listener of this.runtimeListeners) listener(); }
    private installationsChanged() { for (const listener of this.installationListeners) listener(); }
    subscribeRuntime = (listener: () => void) => {
        this.observeHost();
        this.runtimeListeners.add(listener);
        return () => { this.runtimeListeners.delete(listener); };
    };
    subscribeInstallations = (listener: () => void) => {
        this.installationListeners.add(listener);
        return () => { this.installationListeners.delete(listener); };
    };

    private serialize<T>(operation: () => Promise<T>) {
        const result = this.queue.then(() => {
            this.controller.signal.throwIfAborted();
            return operation();
        });
        this.queue = result.then(() => {}, () => {});
        return result;
    }

    private detail(id: string) {
        return this.backend.getOrThrow<InstalledAppPlugin>(endpoint(id) + '/detail', this.options);
    }

    private checkBlockers(id: string) {
        if (!this.owned.has(id)) return;
        const blockers = this.host.getStopBlockers(id);
        if (blockers.length) throw new Error('以下插件通过启动依赖使用此插件：' + blockers.join(', '));
    }

    private async stopOwned(id: string) {
        if (this.owned.has(id)) {
            this.checkBlockers(id);
            await this.host.stopPlugin(id);
            this.owned.delete(id);
        }
    }

    private async load({manifest, entryUrl}: PackageEntry, freshEntry = false): Promise<PluginRuntimeStatus> {
        this.observeHost();
        const {id, version} = manifest;
        const current = this.getRuntimeStatus(id, 'installed');
        if (current?.version === version && (current.state === 'active' || current.state === 'waiting')) return current;
        let plugin: Plugin;
        try {
            const url = new URL(entryUrl, document.baseURI);
            if (typeof entryUrl !== 'string' || !entryUrl.trim() || url.origin !== location.origin
                || !['http:', 'https:'].includes(url.protocol)) throw new Error('已安装插件需要同源的 HTTP 入口地址。');
            const canonical = url.href;
            const previousUrl = this.entryUrls.get(id);
            if (freshEntry) url.searchParams.set('retry', String(Date.now()));
            else if (previousUrl?.canonical === canonical) url.href = previousUrl.loaded;
            plugin = await loadPluginEntry(manifest, url.href);
            this.entryUrls.set(id, {canonical, loaded: url.href});
        } catch (cause) {
            this.entryErrors.set(id, asError(cause));
            this.registrationErrors.delete(id);
            this.notifyRuntime();
            throw cause;
        }
        this.controller.signal.throwIfAborted();
        this.entryErrors.delete(id);
        this.registrationErrors.delete(id);
        const previous = this.host.getPluginStatus(id);
        try {
            if (this.getStartupPlugins().some(builtin => builtin.id === id) ||
                (!this.owned.has(id) && previous && previous.state !== 'inactive')) {
                throw new Error('插件 ID 已被占用：' + id);
            }
            await this.stopOwned(id);
            this.controller.signal.throwIfAborted();
            const result = await this.host.registerPlugin(plugin);
            this.owned.add(id);
            return result;
        } catch (cause) {
            const status = this.host.getPluginStatus(id);
            if (status !== previous && status?.state === 'failed' && status.version === version) this.owned.add(id);
            this.registrationErrors.set(id, asError(cause));
            throw cause;
        } finally {
            this.notifyRuntime();
        }
    }

    restoreEnabled = () => this.serialize(async () => {
        const records = await this.backend.getOrThrow<PackageEntry[]>(path + '/enabled', {
            ...this.options, auth: 'anonymous', suppressErrorMessage: true,
        });
        for (const record of records) {
            this.controller.signal.throwIfAborted();
            try { await this.load(record); }
            catch (error) {
                this.controller.signal.throwIfAborted();
                console.error('恢复应用插件失败。', record?.manifest?.id, error);
            }
        }
    });

    install = (file: File) => this.serialize(async () => {
        const record = await this.backend.postOrThrow<PackageEntry>(path, upload(file), this.options);
        this.installationsChanged();
        return this.load(record, true);
    });

    private async loadEnabled(id: string, retry = false) {
        const record = await this.detail(id);
        if (!record.enabled || record.manifest.id !== id) throw new Error('插件启用记录已变化。');
        return this.load(record, retry && this.entryErrors.has(id));
    }

    enable = (id: string) => this.serialize(async () => {
        await this.backend.postOrThrow(endpoint(id) + '/enabled', {enabled: true}, this.options);
        this.installationsChanged();
        return this.loadEnabled(id);
    });
    retry = (id: string) => this.serialize(() => this.loadEnabled(id, true));

    update = (id: string, file: File) => this.serialize(async () => {
        this.checkBlockers(id);
        await this.backend.postOrThrow<PackageEntry>(endpoint(id) + '/versions', upload(file), this.options);
        this.installationsChanged();
        const record = await this.detail(id);
        if (record.enabled) await this.load(record);
        else {
            await this.stopOwned(id);
            this.clearErrors(id);
        }
    });

    private clearErrors(id: string) {
        this.entryErrors.delete(id);
        this.registrationErrors.delete(id);
        this.notifyRuntime();
    }

    private withdraw(id: string, uninstall: boolean) {
        return this.serialize(async () => {
            const wasRunning = this.owned.has(id);
            await this.stopOwned(id);
            try {
                if (uninstall) await this.backend.postOrThrow(endpoint(id) + '/uninstall', undefined, this.options);
                else await this.backend.postOrThrow(endpoint(id) + '/enabled', {enabled: false}, this.options);
            } catch (error) {
                // The server may have committed before the response was lost. Recover from its durable state.
                if (wasRunning && !this.controller.signal.aborted) {
                    try {
                        const records = await this.listInstalled();
                        const record = records.find(item => item.pluginId === id);
                        if (record?.enabled) await this.load(record);
                    } catch (recoveryError) {
                        throw new AggregateError([error, recoveryError], asError(error).message + ' · ' + asError(recoveryError).message);
                    }
                }
                throw error;
            } finally { this.installationsChanged(); }
            if (uninstall) this.entryUrls.delete(id);
            this.clearErrors(id);
        });
    }

    disable = (id: string) => this.withdraw(id, false);
    uninstall = (id: string) => this.withdraw(id, true);

    dispose() {
        this.controller.abort();
        this.unwatch?.();
        this.installationListeners.clear();
        this.runtimeListeners.clear();
    }
}
