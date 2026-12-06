/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {EventKey, EventListener} from './EventKey.js';
import type {CapabilityKey} from './ServiceKey.js';
import type {PluginServices, ServiceType} from '../plugin.js';

type Action = () => void | Promise<void>;

export type PluginStopScope = 'plugin' | 'application';

export class PluginStopCancelledError extends Error {
    constructor() {
        super('Plugin stop was cancelled.');
        this.name = 'PluginStopCancelledError';
    }
}

export interface PluginStopParticipant {
    /** Pause new user operations and signal cancellation to work that needs it. */
    pause?(scope: PluginStopScope): void | Promise<void>;
    /** Finish pending work and save changes. Throw PluginStopCancelledError to veto the stop. */
    prepare?(scope: PluginStopScope): void | Promise<void>;
    /** Undo temporary changes made by pause or prepare, including a partial failure. */
    cancel?(scope: PluginStopScope): void | Promise<void>;
    /**
     * Remove installed contributions and wait for their consumers to detach.
     * Also used during startup rollback, so it must tolerate partial initialization,
     * absence of preparation and retries, including a change of stop scope.
     */
    withdraw?(scope: PluginStopScope): void | Promise<void>;
}

type RegistrationKind<Handle> = Exclude<keyof Handle, keyof PluginStopParticipant | 'dispose'> extends never
    ? 'registration' : never;

type ContributionKind<Handle> = Handle extends () => Promise<void> ? 'asyncCleanup'
    : Handle extends Action ? 'cleanup'
    : Handle extends {dispose(): void} ? RegistrationKind<Handle>
    : never;

/** Mark registration methods whose effects should become visible when the consuming plugin activates. */
export type PluginContributionMethods<Service> = {
    readonly [Method in keyof Service]?: Service[Method] extends (...args: never[]) => infer Handle
        ? ContributionKind<Handle> : never;
};

export interface PluginContextApi {
    /** Stage a capability declared in provides. Available during activate. */
    provide<Key extends CapabilityKey>(
        key: Key, service: ServiceType<Key>, contributions?: PluginContributionMethods<ServiceType<Key>>,
    ): void;
    /** Read a declared dependency or a capability already provided by this plugin. */
    get<Key extends CapabilityKey>(key: Key): ServiceType<Key>;
    /** Read a service declared in runtimeRequires after startup. */
    getOptional<Key extends CapabilityKey>(key: Key): ServiceType<Key> | undefined;
    /** Connect to a runtime dependency when available. A returned cleanup runs on service withdrawal or unsubscription. */
    onRuntimeService<Key extends CapabilityKey>(key: Key, connect: (service: ServiceType<Key>) => void | (() => void)): () => void;
    /** Subscribe to an event and return an idempotent cancellation function. */
    on<T>(key: EventKey<T>, listener: EventListener<T>): () => void;
    /** Await all listeners in subscription order and report their failures together. */
    emit<T>(key: EventKey<T>, payload: T): Promise<void>;
    /**
     * Register cleanup for shutdown and startup rollback, including for a resource
     * acquired during stop preparation. The return value removes the registration.
     */
    onDispose(cleanup: Action): () => void;
    /** Register the plugin's preparation and contribution withdrawal during activate. */
    onStop(participant: PluginStopParticipant): void;
}

/** Service properties are available to plugins that declare them in requires or provides. */
export type PluginContext = PluginContextApi & Readonly<PluginServices>;

export const pluginCategories = ['system', 'editor', 'workbench', 'component', 'service'] as const;
export type PluginCategory = typeof pluginCategories[number];

export type PluginLogo =
    | {readonly type: 'icon'; readonly name: `Icon${string}`}
    | {readonly type: 'image'; readonly src: string};

export type PluginRuntimeStatus = Readonly<{id: string; version: string} & (
    | {state: 'activating' | 'active' | 'stopping' | 'inactive'}
    | {state: 'waiting'; missingRequires: readonly string[]}
    | {state: 'failed'; error: unknown}
)>;

export interface Plugin {
    readonly id: string;
    readonly name?: string;
    readonly description?: string;
    readonly logo?: PluginLogo;
    readonly category?: PluginCategory;
    /** Declared release version. */
    readonly version: string;
    /** Required services whose providers must activate first. */
    readonly requires: readonly CapabilityKey[];
    /** Services used after startup that do not affect activation order. */
    readonly runtimeRequires?: readonly CapabilityKey[];
    readonly provides: readonly CapabilityKey[];
    activate(context: PluginContext): void | Promise<void>;
    /** Called on stop and after a failed activate. Registered disposals run afterwards. */
    deactivate?(): void | Promise<void>;
}
