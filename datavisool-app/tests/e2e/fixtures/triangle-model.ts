/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

export const vertices = Buffer.alloc(36);
[0, 0, 0, 1, 0, 0, 0, 1, 0].forEach((value, index) => vertices.writeFloatLE(value, index * 4));
const model = {
    asset: {version: '2.0'}, extensionsUsed: ['KHR_materials_unlit'],
    scene: 0, scenes: [{nodes: [0]}], nodes: [{mesh: 0}],
    meshes: [{primitives: [{attributes: {POSITION: 0}, material: 0}]}],
    materials: [{
        extensions: {KHR_materials_unlit: {}},
        pbrMetallicRoughness: {baseColorFactor: [1, 0, 0, 1]},
        doubleSided: true,
    }],
    accessors: [{bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0]}],
    bufferViews: [{buffer: 0, byteOffset: 0, byteLength: vertices.length}],
};

export function gltfWithBuffer(uri: string) {
    return Buffer.from(JSON.stringify({...model, buffers: [{byteLength: vertices.length, uri}]}));
}

export const gltf = gltfWithBuffer(`data:application/octet-stream;base64,${vertices.toString('base64')}`);

export function gltfWithNormals() {
    const normals = Buffer.alloc(vertices.length);
    for (const offset of [8, 20, 32]) normals.writeFloatLE(1, offset);
    const data = Buffer.concat([vertices, normals]);
    return Buffer.from(JSON.stringify({
        ...model,
        meshes: [{primitives: [{attributes: {POSITION: 0, NORMAL: 1}, material: 0}]}],
        accessors: [...model.accessors, {bufferView: 1, componentType: 5126, count: 3, type: 'VEC3'}],
        bufferViews: [...model.bufferViews, {buffer: 0, byteOffset: vertices.length, byteLength: normals.length}],
        buffers: [{byteLength: data.length, uri: `data:application/octet-stream;base64,${data.toString('base64')}`}],
    }));
}

const json = Buffer.from(JSON.stringify({...model, buffers: [{byteLength: vertices.length}]}));
const paddedJson = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 0x20)]);
export const glb = Buffer.alloc(12 + 8 + paddedJson.length + 8 + vertices.length);
glb.writeUInt32LE(0x46546c67, 0);
glb.writeUInt32LE(2, 4);
glb.writeUInt32LE(glb.length, 8);
glb.writeUInt32LE(paddedJson.length, 12);
glb.writeUInt32LE(0x4e4f534a, 16);
paddedJson.copy(glb, 20);
glb.writeUInt32LE(vertices.length, 20 + paddedJson.length);
glb.writeUInt32LE(0x004e4942, 24 + paddedJson.length);
vertices.copy(glb, 28 + paddedJson.length);
