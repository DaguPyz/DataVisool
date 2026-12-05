/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {EventBus} from './EventBus.ts';
import {createPluginList, type PluginListEntry} from './PluginList.ts';
import {ProviderRegistry} from './ProviderRegistry.ts';
import {clearContext, type VisloomContext} from './applicationContext.ts';
import {observable, reaction, runInAction} from 'mobx';
import {
    PluginStopCancelledError,
    type Plugin,
    type PluginContext,
    type PluginContextApi,
    type PluginStopParticipant,
    type PluginStopScope,
    type ServiceType,
} from '@datavisool/sdk/plugin';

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
    readonly pending: Map<string, unknown>;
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

export class Visloom {
    private readonly providers = new ProviderRegistry();
    private readonly events = new EventBus();
    private readonly active = new Map<string, ActivePlugin>();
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
            this.providers.setDeclarations([...knownPlugins, ...ordered]);
            for (const plan of ordered) {
                const entry: ActivePlugin = {
                    plan,
                    pending: new Map(),
                    cleanups: new Set(),
                    stopParticipants: [],
                    state: 'activating',
                };
                try {
                    await plan.activate(this.createContext(entry));
                    const missing = [...plan.provides].filter(name => !entry.pending.has(name));
                    if (missing.length) {
                        throw new Error(`Declared services were not provided: ${missing.join(', ')}.`);
                    }
                    this.providers.commit(plan.id, entry.pending);
                    entry.pending.clear();
                    entry.state = 'active';
                    this.events.activatePlugin(plan.id);
                    this.active.set(plan.id, entry);
                } catch (cause) {
                    const failure = new PluginLifecycleError(plan.id, 'activate', cause);
                    const errors = await this.rollback([entry, ...[...this.active.values()].reverse()]);
                    if (errors.length) {
                        throw new AggregateError([failure, ...errors], 'Visloom startup and rollback failed.');
                    }
                    throw failure;
                }
            }
            runInAction(() => this.running.set(true));
        } finally {
            if (!this.running.get()) this.providers.setDeclarations([]);
            this.starting = false;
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
            ? entry.pending.get(name) as ServiceType<Name>
            : this.providers.get(name);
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
            provide: (name, service) => {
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
                entry.pending.set(name, service);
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
                const readService = () => this.running.get() && entry.state === 'active'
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

        const result = Promise.resolve().then(() => this.performStop(pluginId)).finally(() => {
            this.stopping = undefined;
        });
        this.stopping = {pluginId, result};
        return result;
    }

    private getStopEntries(pluginId: string | undefined): ActivePlugin[] {
        if (pluginId === undefined) return [...this.active.values()].reverse();
        const entry = this.active.get(pluginId);
        if (!entry) throw new Error(`Plugin '${pluginId}' is not active.`);

        const dependents = [...this.active.values()]
            .filter(candidate => [...candidate.plan.requires].some(name => entry.plan.provides.has(name)))
            .map(candidate => candidate.plan.id);
        if (dependents.length) {
            throw new Error(`Plugin '${pluginId}' is required by plugins: ${dependents.join(', ')}.`);
        }
        return [entry];
    }

    private async performStop(pluginId: string | undefined): Promise<void> {
        const entries = this.getStopEntries(pluginId);
        const scope = pluginId === undefined ? 'application' : 'plugin';
        const registrations = entries.flatMap(entry => [...entry.stopParticipants].reverse());
        const attempted = new Set<StopRegistration>();
        const ids = this.pauseEntries(entries);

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
            for (const entry of entries) entry.state = 'active';
            this.events.resume(ids);
            if (errors.length) {
                throw new AggregateError([error, ...errors], 'Visloom failed to stop and restore plugin preparations.');
            }
            throw error;
        }

        const errors: unknown[] = [];
        for (const entry of entries) await this.dispose(entry, errors);
        if (scope === 'application') {
            runInAction(() => this.running.set(false));
            this.providers.setDeclarations([]);
            clearContext(this.context);
        }
        if (errors.length) throw new AggregateError(errors, 'Visloom encountered plugin cleanup errors.');
    }

    private pauseEntries(entries: readonly ActivePlugin[]): string[] {
        const ids = entries.map(entry => entry.plan.id);
        for (const entry of entries) entry.state = 'stopping';
        this.events.pause(ids);
        return ids;
    }

    private async rollback(entries: readonly ActivePlugin[]): Promise<unknown[]> {
        const ids = this.pauseEntries(entries);
        const errors: unknown[] = [];
        // Startup may already have dispatched notifications to an earlier plugin in this batch.
        for (const entry of entries) {
            for (const registration of [...entry.stopParticipants].reverse()) {
                await collect(errors, () => runStopHook(registration, 'pause', 'application'));
            }
        }
        await this.events.waitForIdle(ids);
        for (const entry of entries) {
            for (const registration of [...entry.stopParticipants].reverse()) {
                await collect(errors, () => runStopHook(registration, 'withdraw', 'application'));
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
        } finally {
            entry.state = 'inactive';
            entry.pending.clear();
            entry.stopParticipants.length = 0;
            this.providers.removePlugin(id);
            this.events.removePlugin(id);
            this.active.delete(id);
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
