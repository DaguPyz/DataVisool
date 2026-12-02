/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {CapabilityKey, ServiceKey} from './plugin/ServiceKey.js';

export {PluginStopCancelledError} from './plugin/Plugin.js';
export type {Plugin, PluginContext, PluginContextApi, PluginStopParticipant, PluginStopScope} from './plugin/Plugin.js';
export {createEventKey} from './plugin/EventKey.js';
export type {EventKey, EventListener} from './plugin/EventKey.js';
export {createServiceKey} from './plugin/ServiceKey.js';
export type {CapabilityKey, ServiceKey} from './plugin/ServiceKey.js';

/** Types for existing consumers that access services by name or context property. */
export interface PluginServices {}

export type ServiceType<Key extends CapabilityKey> = Key extends ServiceKey<infer Value> ? Value
    : Key extends keyof PluginServices ? PluginServices[Key] : unknown;
