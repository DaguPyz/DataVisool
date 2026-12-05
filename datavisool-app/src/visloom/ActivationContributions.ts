/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {PluginStopParticipant} from '@datavisool/sdk/plugin';

type Cleanup = () => void | Promise<void>;
type Registration = PluginStopParticipant & {dispose: Cleanup};
type ContributionKind = 'cleanup' | 'asyncCleanup' | 'registration';
export type ContributionMethods = Readonly<Record<string, ContributionKind>>;

export function readContributionMethods(service: unknown, methods: ContributionMethods): ContributionMethods {
    if (service === null || typeof service !== 'object') throw new TypeError('Contribution methods require a service object.');
    for (const [name, kind] of Object.entries(methods)) {
        if (typeof Reflect.get(service, name) !== 'function' || !['cleanup', 'asyncCleanup', 'registration'].includes(kind)) {
            throw new TypeError(`Invalid contribution method '${name}'.`);
        }
    }
    return Object.freeze({...methods});
}

/** One activation owns its staged calls and the handles returned when they are committed. */
export class ActivationContributions {
    private readonly views = new Map<string, object>();
    private readonly pending = new Set<() => void>();
    private readonly installed: Cleanup[] = [];
    private phase: 'pending' | 'committed' | 'closed' = 'pending';

    view(key: string, service: object, methods: ContributionMethods): object {
        let view = this.views.get(key);
        if (view) return view;
        const overrides = new Map<PropertyKey, (...args: unknown[]) => unknown>();
        for (const [name, kind] of Object.entries(methods)) {
            overrides.set(name, (...args: unknown[]) => {
                if (this.phase === 'closed') throw new Error('Plugin contribution scope is closed.');
                const register = () => Reflect.apply(Reflect.get(service, name), service, args) as Cleanup | Registration;
                return this.phase === 'committed' ? register() : this.stage(kind, register);
            });
        }
        // Use a separate target so even frozen service objects can expose staged methods.
        // Forward ordinary reads to the live provider (including getters with a private receiver).
        view = new Proxy(Object.create(Object.getPrototypeOf(service)) as object, {
            get: (_, property) => {
                if (overrides.has(property)) return overrides.get(property);
                const value = Reflect.get(service, property, service);
                if (typeof value === 'function' && !Object.hasOwn(service, property) && !(property in Object.prototype)) {
                    return value.bind(service);
                }
                return value;
            },
            has: (_, property) => property in service,
            set: (_, property, value) => Reflect.set(service, property, value, service),
            ownKeys: () => Reflect.ownKeys(service),
            getOwnPropertyDescriptor: (_, property) => {
                const descriptor = Object.getOwnPropertyDescriptor(service, property);
                if (descriptor) return {...descriptor, configurable: true};
            },
        });
        this.views.set(key, view);
        return view;
    }

    private stage(kind: ContributionKind, register: () => Cleanup | Registration) {
        let registration: Registration | undefined;
        let withdrawing: Promise<void> | undefined;
        const install = () => {
            const handle = register();
            registration = typeof handle === 'function' ? {dispose: handle} : handle;
            this.installed.push(dispose);
        };
        const dispose = () => {
            this.pending.delete(install);
            if (withdrawing || !registration) return withdrawing;
            const current = registration;
            registration = undefined;
            try {
                const result = current.dispose();
                if (result && typeof result.then === 'function') {
                    withdrawing = result.catch(error => {
                        registration = current;
                        throw error;
                    }).finally(() => { withdrawing = undefined; });
                    return withdrawing;
                }
            } catch (error) {
                registration = current;
                throw error;
            }
        };
        this.pending.add(install);
        if (kind === 'cleanup') return dispose;
        if (kind === 'asyncCleanup') return async () => { await dispose(); };
        return {
            dispose,
            pause: scope => registration?.pause?.(scope),
            prepare: scope => registration?.prepare?.(scope),
            cancel: scope => registration?.cancel?.(scope),
            withdraw: scope => registration?.withdraw?.(scope),
        } satisfies Registration;
    }

    commit(): void {
        for (const install of this.pending) install();
        this.pending.clear();
        this.phase = 'committed';
    }

    /** Invoke every inverse before yielding so synchronous registries can roll back inside the same action. */
    close(): Promise<void> {
        this.phase = 'closed';
        this.pending.clear();
        this.views.clear();
        const cleanups = this.installed.splice(0).reverse();
        return Promise.allSettled(cleanups.map(async cleanup => cleanup())).then(results => {
            const errors = results.filter(result => result.status === 'rejected').map(result => result.reason);
            if (errors.length) throw new AggregateError(errors, 'Plugin contribution cleanup failed.');
        });
    }
}
