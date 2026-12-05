/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {observable, runInAction} from 'mobx';
import type {ServiceType} from '@datavisool/sdk/plugin';
import type {ActivationContributions, ContributionMethods} from './ActivationContributions.ts';

export interface ProvidedService {
    readonly service: unknown;
    readonly contributions?: ContributionMethods;
}

export class ProviderRegistry {
    private readonly providers = observable.map<string, ProvidedService & {pluginId: string}>(undefined, {deep: false});
    private readonly declaredProviders = new Map<string, Set<string>>();

    /** Keep provider names for diagnostics after a plugin is disabled or stopped. */
    setDeclarations(plugins: readonly {id: string; provides: Iterable<string>}[]): void {
        this.declaredProviders.clear();
        for (const {id, provides} of plugins) {
            for (const name of provides) {
                const ids = this.declaredProviders.get(name) ?? new Set<string>();
                ids.add(id);
                this.declaredProviders.set(name, ids);
            }
        }
    }

    commit(pluginId: string, pending: ReadonlyMap<string, ProvidedService>): void {
        for (const name of pending.keys()) {
            if (this.providers.has(name)) throw new Error(`Service '${name}' is already registered.`);
        }
        runInAction(() => {
            for (const [name, service] of pending) this.providers.set(name, {pluginId, ...service});
        });
    }

    has(name: string): boolean {
        return this.providers.has(name);
    }

    get<Name extends string>(name: Name, scope?: ActivationContributions): ServiceType<Name> {
        const provider = this.providers.get(name);
        if (provider) {
            if (scope && provider.contributions) return scope.view(name, provider.service as object, provider.contributions) as ServiceType<Name>;
            return provider.service as ServiceType<Name>;
        }

        const declared = this.declaredProviders.get(name);
        if (declared) {
            const ids = [...declared].map(id => `'${id}'`).join(', ');
            throw new Error(`Service '${name}' has no active provider. Check that a provider plugin (${ids}) is installed and loaded.`);
        }
        throw new Error(`Service '${name}' is not registered. Check the service name and enable a plugin that provides it.`);
    }

    getOptional<Name extends string>(name: Name): ServiceType<Name> | undefined {
        return this.providers.get(name)?.service as ServiceType<Name> | undefined;
    }

    removePlugin(pluginId: string): void {
        runInAction(() => {
            for (const [name, provider] of this.providers) {
                if (provider.pluginId === pluginId) this.providers.delete(name);
            }
        });
    }
}
