/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
/**
 * 生成用于并发校验的 JSON 快照。
 *
 * JSON 序列化会忽略对象中的 `undefined` 字段，两次比较使用相同的表示。
 */
export function toSerializableSnapshot(value: unknown): unknown {
    const serialized = JSON.stringify(value);
    return serialized === undefined ? null : JSON.parse(serialized);
}
