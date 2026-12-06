/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {EventBus} from './EventBus.ts';
import {createPluginList, orderPluginEntries, readPlugin, type PluginListEntry} from './PluginList.ts';
import {ActivationContributions, readContributionMethods, type ContributionMethods} from './ActivationContributions.ts';
import {ProviderRegistry, type ProvidedService} from './ProviderRegistry.ts';
import {clearContext, type VisloomContext} from './applicationContext.ts';
import {observable, reaction, runInAction} from 'mobx';
import {
    PluginStopCancelledError,
    type Plugin,
    type PluginRuntimeStatus,
    type PluginContext,
    type PluginContextApi,
    type PluginStopParticipant,
    type PluginStopScope,
    type ServiceType,
} from '@datavisool/sdk/plugin';

export type {PluginRuntimeStatus} from '@datavisool/sdk/plugin';

type Cleanup = () => void | Promise<void>;
type StopHook = keyof PluginStopParticipant;
type LifecyclePhase = 'activate' | StopHook | 'deactivate' | 'dispose';

interface StopRegistration {
    readonly pluginId: string;
    readonly participant: PluginStopParticipant;
    withdrawnIn?: PluginStopScope;
}

interface ActivePlugin {
    readonly plan: PluginListEntry;
    readonly pending: Map<string, ProvidedService>;
    readonly contributions: ActivationContributions;
    readonly cleanups: Set<Cleanup>;
    readonly stopParticipants: StopRegistration[];
    state: 'activating' | 'active' | 'stopping' | 'disposing' | 'inactive';
}

export class PluginLifecycleError extends Error {
    readonly pluginId: string;
    readonly phase: LifecyclePhase;
    readonly cause: unknown;

    constructor(pluginId: string, phase: LifecyclePhase, cause: unknown) {
        const detail = cause instanceof Error ? cause.message : typeof cause === 'string' ? cause : '';
        super(`Plugin '${pluginId}' failed during ${phase}${detail ? `: ${detail}` : '.'}`);
        this.name = 'PluginLifecycleError';
        this.pluginId = pluginId;
        this.phase = phase;
        this.cause = cause;
    }
}

export class PluginStopBlockedError extends Error {
    readonly pluginId: string;
    readonly dependentIds: readonly string[];

    constructor(pluginId: string, dependentIds: readonly string[]) {
        super(`Plugin '${pluginId}' is required by plugins: ${dependentIds.join(', ')}.`);
        this.name = 'PluginStopBlockedError';
        this.pluginId = pluginId;
        this.dependentIds = Object.freeze([...dependentIds]);
    }
}

export class Visloom {
    private readonly providers = new ProviderRegistry();
    private readonly events = new EventBus();
    private readonly active = observable.map<string, ActivePlugin>(undefined, {deep: false});
    private readonly waiting = new Map<string, PluginListEntry>();
    private readonly statuses = observable.map<string, PluginRuntimeStatus>(undefined, {deep: false});
    private startupDeclarations: readonly {id: string; provides: Iterable<string>}[] = [];
    private startupPlugins: readonly Omit<Plugin, 'activate' | 'deactivate'>[] = [];
    private changes: Promise<void> = Promise.resolve();
    private readonly running = observable.box(false);
    private starting = false;
    private stopping?: {pluginId: string | undefined; result: Promise<void>};

    /** Read activated capabilities from application modules. */
    readonly context: VisloomContext = Object.freeze({
        get: <Name extends string>(name: Name): ServiceType<Name> => this.get(name),
    });

    /** Start a plugin list after checking all declarations and dependencies. */
    async start(
        plugins: readonly Plugin[],
        knownPlugins: readonly Pick<Plugin, 'id' | 'provides'>[] = [],
    ): Promise<void> {
        if (this.starting || this.stopping) throw new Error('Visloom is already changing plugin state.');
        if (this.running.get()) throw new Error('Visloom is already running.');

        this.starting = true;
        try {
            const ordered = createPluginList(plugins);
            this.startupPlugins = Object.freeze(plugins.map(({id, name, description, logo, category, version, requires, runtimeRequires, provides}) =>
                Object.freeze({id, name, description, logo: logo && Object.freeze({...logo}), category, version, requires: Object.freeze([...requires]),
                    runtimeRequires: Object.freeze([...(runtimeRequires ?? [])]), provides: Object.freeze([...provides])})));
            this.startupDeclarations = [...knownPlugins, ...ordered];
            this.providers.setDeclarations(this.startupDeclarations);
            for (const plan of ordered) await this.activate(plan, 'application');
            runInAction(() => this.running.set(true));
        } finally {
            if (!this.running.get()) {
                this.startupPlugins = [];
                this.startupDeclarations = [];
                this.providers.setDeclarations([]);
                runInAction(() => this.statuses.clear());
            }
            this.starting = false;
        }
    }

    /** Register and activate a plugin, or retain its declaration until all startup services are online. */
    registerPlugin(plugin: Plugin): Promise<PluginRuntimeStatus> {
        if (!this.running.get() || this.starting || this.stopping) {
            return Promise.reject(new Error('Visloom must be running to register a plugin.'));
        }
        return this.enqueue(async () => {
            const plan = readPlugin(plugin);
            const ordered = orderPluginEntries([
                ...Array.from(this.active.values(), entry => entry.plan), ...this.waiting.values(), plan,
            ], true);
            this.waiting.set(plan.id, plan);
            this.refreshDeclarations();
            for (const candidate of ordered) {
                if (!this.waiting.has(candidate.id)) continue;
                if (this.updateWaitingStatus(candidate)) continue;
                this.waiting.delete(candidate.id);
                try {
                    await this.activate(candidate, 'plugin');
                } catch (error) {
                    this.setStatus({id: candidate.id, version: candidate.version, state: 'failed', error});
                    this.refreshDeclarations();
                    // Failure of a newly woken consumer belongs to that consumer.
                    if (candidate === plan) throw error;
                }
            }
            return this.statuses.get(plan.id)!;
        });
    }

    getPluginStatus(pluginId: string): PluginRuntimeStatus | undefined {
        return this.statuses.get(pluginId);
    }

    getStartupPlugins() {
        return this.startupPlugins;
    }

    getPluginStatuses(): readonly PluginRuntimeStatus[] {
        return Array.from(this.statuses.values());
    }

    /** Delivers the initial snapshot and each subsequent change. */
    subscribePluginStatus(listener: (statuses: readonly PluginRuntimeStatus[]) => void): () => void {
        return reaction(() => this.getPluginStatuses(), listener, {fireImmediately: true});
    }

    getStopBlockers(pluginId: string): readonly string[] {
        const provider = this.active.get(pluginId);
        if (!provider) return [];
        return Array.from(this.active.values())
            .filter(candidate => [...candidate.plan.requires].some(name => provider.plan.provides.has(name)))
            .map(candidate => candidate.plan.id);
    }

    private setStatus(status: PluginRuntimeStatus): void {
        runInAction(() => this.statuses.set(status.id, Object.freeze(status)));
    }

    private updateWaitingStatus(plan: PluginListEntry): boolean {
        const missing = [...plan.requires].filter(name => !this.providers.has(name));
        if (!missing.length) return false;
        const current = this.statuses.get(plan.id);
        if (current?.state !== 'waiting' || current.missingRequires.length !== missing.length
            || missing.some((name, i) => name !== current.missingRequires[i])) {
            this.setStatus({id: plan.id, version: plan.version, state: 'waiting', missingRequires: Object.freeze(missing)});
        }
        return true;
    }

    private refreshDeclarations(): void {
        this.providers.setDeclarations([...this.startupDeclarations, ...this.waiting.values(),
            ...Array.from(this.active.values(), entry => entry.plan)]);
    }

    private enqueue<T>(operation: () => Promise<T>): Promise<T> {
        const result = this.changes.then(operation);
        this.changes = result.then(() => {}, () => {});
        return result;
    }

    private async activate(plan: PluginListEntry, scope: PluginStopScope): Promise<void> {
        const entry: ActivePlugin = {
            plan, state: 'activating', pending: new Map(), cleanups: new Set(),
            stopParticipants: [], contributions: new ActivationContributions(),
        };
        this.setStatus({id: plan.id, version: plan.version, state: 'activating'});
        let undo: Promise<void> | undefined;
        try {
            await plan.activate(this.createContext(entry));
            const missing = [...plan.provides].filter(name => !entry.pending.has(name));
            if (missing.length) throw new Error(`Declared services were not provided: ${missing.join(', ')}.`);
            runInAction(() => {
                try {
                    entry.contributions.commit();
                    this.providers.commit(plan.id, entry.pending);
                } catch (error) {
                    undo = entry.contributions.close();
                    throw error;
                }
                entry.pending.clear();
                entry.state = 'active';
                this.events.activatePlugin(plan.id);
                this.active.set(plan.id, entry);
                this.setStatus({id: plan.id, version: plan.version, state: 'active'});
            });
        } catch (cause) {
            const failure = new PluginLifecycleError(plan.id, 'activate', cause);
            const errors: unknown[] = [];
            if (undo) await collect(errors, () => undo);
            const affected = scope === 'application' ? [entry, ...Array.from(this.active.values()).reverse()] : [entry];
            errors.push(...await this.rollback(affected, scope));
            if (errors.length) {
                const message = scope === 'application' ? 'Visloom startup and rollback failed.'
                    : `Plugin '${plan.id}' activation and rollback failed.`;
                throw new AggregateError([failure, ...errors], message);
            }
            throw failure;
        }
    }

    /** Read an activated capability from the application entry point. */
    get<Name extends string>(name: Name): ServiceType<Name> {
        if (!this.running.get()) throw new Error('Visloom is not running.');
        return this.providers.get(name);
    }

    /** Read the startup version declaration of an active plugin. */
    getPluginVersion(pluginId: string): string | undefined {
        return this.active.get(pluginId)?.plan.version;
    }

    /** Stop one plugin after checking that all its dependents have stopped. */
    stopPlugin(pluginId: string): Promise<void> {
        if (typeof pluginId !== 'string' || !pluginId.trim()) {
            return Promise.reject(new Error('Plugin ID cannot be empty.'));
        }
        return this.requestStop(pluginId);
    }

    /** Prepare all active plugins before any contribution is withdrawn. */
    stop(): Promise<void> {
        return this.requestStop();
    }

    private readPluginService<Name extends string>(entry: ActivePlugin, name: Name): ServiceType<Name> {
        const {plan} = entry;
        if (!plan.requires.has(name) && !plan.provides.has(name)) {
            throw new Error(`Plugin '${plan.id}' cannot read undeclared service '${name}'.`);
        }
        return entry.pending.has(name)
            ? entry.pending.get(name)!.service as ServiceType<Name>
            : this.providers.get(name, entry.state === 'activating' ? entry.contributions : undefined);
    }

    private createContext(entry: ActivePlugin): PluginContext {
        const {plan} = entry;
        const assertUsable = () => {
            if (entry.state === 'inactive') throw new Error(`Plugin '${plan.id}' context is no longer active.`);
        };
        const assertCanRegister = () => {
            assertUsable();
            if (entry.state === 'stopping' || entry.state === 'disposing') {
                throw new Error(`Plugin '${plan.id}' is stopping.`);
            }
        };
        const assertRuntimeDependency = (name: string) => {
            if (!plan.runtimeRequires.has(name)) {
                throw new Error(`Plugin '${plan.id}' did not declare runtime service '${name}'.`);
            }
        };

        const context: PluginContextApi = {
            provide: (name, service, contributions) => {
                assertUsable();
                if (entry.state !== 'activating') {
                    throw new Error(`Plugin '${plan.id}' can only register services during activate().`);
                }
                if (!plan.provides.has(name)) {
                    throw new Error(`Plugin '${plan.id}' cannot provide undeclared service '${name}'.`);
                }
                if (entry.pending.has(name)) {
                    throw new Error(`Plugin '${plan.id}' already provided service '${name}'.`);
                }
                entry.pending.set(name, {service, contributions: contributions === undefined
                    ? undefined : readContributionMethods(service, contributions as ContributionMethods)});
            },
            get: name => {
                assertUsable();
                return this.readPluginService(entry, name);
            },
            getOptional: name => {
                assertUsable();
                assertRuntimeDependency(name);
                if (!this.running.get() || entry.state === 'activating') {
                    throw new Error(`Plugin '${plan.id}' can only read runtime service '${name}' after activation and startup.`);
                }
                return this.providers.getOptional(name);
            },
            onRuntimeService: (name, connect) => {
                assertCanRegister();
                assertRuntimeDependency(name);
                const readService = () => this.running.get() && this.active.get(plan.id) === entry
                    ? this.providers.getOptional(name)
                    : undefined;
                const current = readService();
                let disconnect = current === undefined ? undefined : connect(current);
                const unwatch = reaction(
                    readService,
                    service => {
                        const previous = disconnect;
                        disconnect = undefined;
                        previous?.();
                        if (service !== undefined) disconnect = connect(service);
                    },
                    {
                        onError: error => console.error(`Plugin '${plan.id}' could not update runtime service '${name}'.`, error),
                    },
                );
                const cleanup = () => {
                    unwatch();
                    disconnect?.();
                };
                entry.cleanups.add(cleanup);
                return () => {
                    if (entry.cleanups.delete(cleanup)) cleanup();
                };
            },
            on: (key, listener) => {
                assertCanRegister();
                return this.events.on(plan.id, key, listener, entry.state === 'activating');
            },
            emit: async (key, payload) => {
                assertUsable();
                await this.events.emit(key, payload);
            },
            onDispose: cleanup => {
                assertUsable();
                if (entry.state === 'disposing') throw new Error(`Plugin '${plan.id}' is already cleaning up.`);
                const registration = () => cleanup();
                entry.cleanups.add(registration);
                return () => { entry.cleanups.delete(registration); };
            },
            onStop: participant => {
                assertUsable();
                if (entry.state !== 'activating') {
                    throw new Error(`Plugin '${plan.id}' can only register stop participants during activate().`);
                }
                entry.stopParticipants.push({
                    pluginId: plan.id,
                    participant: {
                        pause: participant.pause?.bind(participant),
                        prepare: participant.prepare?.bind(participant),
                        cancel: participant.cancel?.bind(participant),
                        withdraw: participant.withdraw?.bind(participant),
                    },
                });
            },
        };
        for (const name of new Set([...plan.requires, ...plan.provides])) {
            Object.defineProperty(context, name, {get: () => context.get(name)});
        }
        return Object.freeze(context) as PluginContext;
    }

    private requestStop(pluginId?: string): Promise<void> {
        if (this.starting) return Promise.reject(new Error('Visloom is starting.'));
        if (this.stopping) {
            return this.stopping.pluginId === pluginId
                ? this.stopping.result
                : Promise.reject(new Error('Visloom is already stopping plugins.'));
        }

        const result = this.enqueue(() => this.performStop(pluginId)).finally(() => {
            this.stopping = undefined;
        });
        this.stopping = {pluginId, result};
        return result;
    }

    private getStopEntries(pluginId: string | undefined): ActivePlugin[] {
        if (pluginId === undefined) return [...this.active.values()].reverse();
        const entry = this.active.get(pluginId);
        if (!entry) throw new Error(`Plugin '${pluginId}' is not active.`);

        const dependents = this.getStopBlockers(pluginId);
        if (dependents.length) throw new PluginStopBlockedError(pluginId, dependents);
        return [entry];
    }

    private async performStop(pluginId: string | undefined): Promise<void> {
        if (pluginId !== undefined && (this.waiting.delete(pluginId) || this.statuses.get(pluginId)?.state === 'failed')) {
            const {version} = this.statuses.get(pluginId)!;
            this.setStatus({id: pluginId, version, state: 'inactive'});
            this.refreshDeclarations();
            return;
        }
        const entries = this.getStopEntries(pluginId);
        const scope = pluginId === undefined ? 'application' : 'plugin';
        const registrations = entries.flatMap(entry => [...entry.stopParticipants].reverse());
        const attempted = new Set<StopRegistration>();
        const ids = this.pauseEntries(entries);
        runInAction(() => {
            for (const {plan} of entries) this.setStatus({id: plan.id, version: plan.version, state: 'stopping'});
        });

        try {
            await runPreparations(registrations, 'pause', scope, attempted);
            await this.events.waitForIdle(ids);
            await runPreparations(registrations, 'prepare', scope, attempted);
            for (const registration of registrations) {
                if (registration.withdrawnIn === scope) continue;
                await runStopHook(registration, 'withdraw', scope);
                registration.withdrawnIn = scope;
            }
        } catch (error) {
            const errors: unknown[] = [];
            for (const registration of [...attempted].reverse()) {
                await collect(errors, () => runStopHook(registration, 'cancel', scope));
            }
            runInAction(() => {
                for (const entry of entries) {
                    entry.state = 'active';
                    this.setStatus({id: entry.plan.id, version: entry.plan.version, state: 'active'});
                }
            });
            this.events.resume(ids);
            if (errors.length) {
                throw new AggregateError([error, ...errors], 'Visloom failed to stop and restore plugin preparations.');
            }
            throw error;
        }

        const errors: unknown[] = [];
        for (const entry of entries) await this.dispose(entry, errors);
        if (scope === 'application') {
            this.startupPlugins = [];
            this.waiting.clear();
            this.startupDeclarations = [];
            runInAction(() => {
                this.running.set(false);
                this.statuses.clear();
            });
            this.providers.setDeclarations([]);
            clearContext(this.context);
        } else {
            const {id, version} = entries[0].plan;
            this.setStatus({id, version, state: 'inactive'});
            this.refreshDeclarations();
            for (const waiting of this.waiting.values()) this.updateWaitingStatus(waiting);
        }
        if (errors.length) throw new AggregateError(errors, 'Visloom encountered plugin cleanup errors.');
    }

    private pauseEntries(entries: readonly ActivePlugin[]): string[] {
        const ids = entries.map(entry => entry.plan.id);
        for (const entry of entries) entry.state = 'stopping';
        this.events.pause(ids);
        return ids;
    }

    private async rollback(entries: readonly ActivePlugin[], scope: PluginStopScope): Promise<unknown[]> {
        const ids = this.pauseEntries(entries);
        const errors: unknown[] = [];
        // Startup may already have dispatched notifications to an earlier plugin in this batch.
        for (const entry of entries) {
            for (const registration of [...entry.stopParticipants].reverse()) {
                await collect(errors, () => runStopHook(registration, 'pause', scope));
            }
        }
        await this.events.waitForIdle(ids);
        for (const entry of entries) {
            for (const registration of [...entry.stopParticipants].reverse()) {
                await collect(errors, () => runStopHook(registration, 'withdraw', scope));
            }
            await this.dispose(entry, errors);
        }
        return errors;
    }

    private async dispose(entry: ActivePlugin, errors: unknown[]): Promise<void> {
        const {id, deactivate} = entry.plan;
        entry.state = 'disposing';
        try {
            if (deactivate) await runCleanup(id, 'deactivate', deactivate, errors);
            for (const cleanup of [...entry.cleanups].reverse()) {
                if (entry.cleanups.delete(cleanup)) await runCleanup(id, 'dispose', cleanup, errors);
            }
            await collect(errors, () => entry.contributions.close());
        } finally {
            entry.state = 'inactive';
            entry.pending.clear();
            entry.stopParticipants.length = 0;
            this.providers.removePlugin(id);
            this.events.removePlugin(id);
            runInAction(() => this.active.delete(id));
        }
    }
}

async function runPreparations(
    registrations: readonly StopRegistration[],
    phase: 'pause' | 'prepare',
    scope: PluginStopScope,
    attempted: Set<StopRegistration>,
): Promise<void> {
    for (const registration of registrations) {
        if (!registration.participant[phase]) continue;
        attempted.add(registration);
        await runStopHook(registration, phase, scope);
    }
}

async function runStopHook(
    registration: StopRegistration,
    phase: StopHook,
    scope: PluginStopScope,
): Promise<void> {
    const hook = registration.participant[phase];
    if (!hook) return;
    try {
        await hook(scope);
    } catch (cause) {
        if (phase === 'prepare' && cause instanceof PluginStopCancelledError) throw cause;
        throw new PluginLifecycleError(registration.pluginId, phase, cause);
    }
}

async function collect(errors: unknown[], run: Cleanup): Promise<void> {
    try {
        await run();
    } catch (error) {
        errors.push(error);
    }
}

async function runCleanup(
    pluginId: string,
    phase: 'deactivate' | 'dispose',
    cleanup: Cleanup,
    errors: unknown[],
): Promise<void> {
    try {
        await cleanup();
    } catch (cause) {
        errors.push(new PluginLifecycleError(pluginId, phase, cause));
    }
}
