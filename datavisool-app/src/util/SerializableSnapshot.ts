/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {isEqual} from "lodash";

interface SnapshotChange {
    fieldPath: string;
    expectedValue: unknown;
    currentValue: unknown;
}

/**
 * 生成用于并发校验的 JSON 快照。
 *
 * JSON 序列化会忽略对象中的 `undefined` 字段，两次比较使用相同的表示。
 */
export function toSerializableSnapshot(value: unknown): unknown {
    const serialized = JSON.stringify(value);
    return serialized === undefined ? null : JSON.parse(serialized);
}

/** 按快照在 JSON 中的实际表示比较，冲突判断和差异提示使用同一份结果。 */
export function diffSnapshots(expected: unknown, current: unknown, path: string): SnapshotChange[] {
    return diffValues(toSerializableSnapshot(expected), toSerializableSnapshot(current), path);
}

function diffValues(expected: unknown, current: unknown, path: string): SnapshotChange[] {
    if (isEqual(expected, current))
        return [];
    if (isRecord(expected) && isRecord(current)) {
        const keys = [...new Set([...Object.keys(expected), ...Object.keys(current)])].sort();
        return keys.flatMap(key => diffValues(expected[key], current[key], `${path}.${key}`));
    }
    if (Array.isArray(expected) && Array.isArray(current)) {
        const changes: SnapshotChange[] = [];
        if (expected.length !== current.length)
            changes.push({fieldPath: `${path}.length`, expectedValue: expected.length, currentValue: current.length});
        for (let index = 0; index < Math.max(expected.length, current.length); index += 1)
            changes.push(...diffValues(expected[index], current[index], `${path}[${index}]`));
        return changes;
    }
    return [{fieldPath: path, expectedValue: expected, currentValue: current}];
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}
