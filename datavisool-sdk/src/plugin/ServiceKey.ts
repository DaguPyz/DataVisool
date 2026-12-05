/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

declare const serviceType: unique symbol;

/** Stable service ID shared by providers and consumers. */
export type CapabilityKey = string;

/** Associates a service ID with its value type at compile time. */
export type ServiceKey<Value> = CapabilityKey & Readonly<{
    [serviceType]: (value: Value) => Value;
}>;

/** Return the original string so separate copies of a contract share the same service ID. */
export function createServiceKey<Value>(id: CapabilityKey): ServiceKey<Value> {
    if (typeof id !== 'string' || !id.trim()) throw new Error('Service key ID cannot be empty.');
    return id as ServiceKey<Value>;
}

// Reserve the same names in the browser, Node and the server-side validator.
const reservedServiceNames = new Set([
    'provide', 'get', 'getOptional', 'onRuntimeService', 'on', 'emit', 'onDispose', 'onStop', 'then',
    'constructor', 'toString', 'toLocaleString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', 'propertyIsEnumerable',
    '__proto__', '__defineGetter__', '__defineSetter__', '__lookupGetter__', '__lookupSetter__',
]);

export function isReservedServiceName(name: string): boolean {
    return reservedServiceNames.has(name);
}
