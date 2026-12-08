/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {strToU8, zipSync} from 'fflate';

export const coloredObj = Buffer.from([
    'o Checkpoint',
    'v -1 -1 0 1 0 0',
    'v 1 -1 0 1 0 0',
    'v 1 1 0 1 0 0',
    'v -1 1 0 1 0 0',
    'vn 0 0 1',
    'f 1//1 2//1 3//1',
    'f 1//1 3//1 4//1',
    '',
].join('\n'));

// The FBX loader examines the first 191 characters when detecting the ASCII format.
const fbxHeader = ';'.padEnd(200, '-');
export const coloredFbx = Buffer.from(`${fbxHeader}
; FBX 7.4.0
FBXHeaderExtension:  {
\tFBXVersion: 7400
}
Objects:  {
\tGeometry: 1001, "Geometry::Checkpoint", "Mesh" {
\t\tVertices: *12 {
\t\t\ta: -1,-1,0,1,-1,0,1,1,0,-1,1,0
\t\t}
\t\tPolygonVertexIndex: *6 {
\t\t\ta: 0,1,-3,0,2,-4
\t\t}
\t\tLayerElementNormal: 0 {
\t\t\tMappingInformationType: "ByPolygonVertex"
\t\t\tReferenceInformationType: "Direct"
\t\t\tNormals: *18 {
\t\t\t\ta: 0,0,1,0,0,1,0,0,1,0,0,1,0,0,1,0,0,1
\t\t\t}
\t\t}
\t\tLayerElementColor: 0 {
\t\t\tMappingInformationType: "ByPolygonVertex"
\t\t\tReferenceInformationType: "Direct"
\t\t\tColors: *24 {
\t\t\t\ta: 1,0,0,1,1,0,0,1,1,0,0,1,1,0,0,1,1,0,0,1,1,0,0,1
\t\t\t}
\t\t}
\t}
\tModel: 1002, "Model::Checkpoint", "Mesh" {
\t}
}
Connections:  {
\tC: "OO",1001,1002
\tC: "OO",1002,0
}
`);

function floats(values: number[]) {
    const bytes = Buffer.alloc(values.length * 4);
    values.forEach((value, index) => bytes.writeFloatLE(value, index * 4));
    return bytes;
}

const redMaterial = {
    extensions: {KHR_materials_unlit: {}},
    pbrMetallicRoughness: {baseColorFactor: [1, 0, 0, 1]},
    doubleSided: true,
};

function packBuffers(buffers: Buffer[]) {
    let byteOffset = 0;
    const bufferViews = buffers.map(bytes => {
        const view = {buffer: 0, byteOffset, byteLength: bytes.length};
        byteOffset += bytes.length;
        return view;
    });
    return {binary: Buffer.concat(buffers), bufferViews};
}

export function animatedModelArchive() {
    const positions = floats([-1, -1, 0, 1, -1, 0, 0, 1, 0]);
    const times = floats([0, 0.6, 1.2]);
    const translations = floats([-0.4, 0, 0, 0.4, 0, 0, -0.4, 0, 0]);
    const {binary, bufferViews} = packBuffers([positions, times, translations]);
    const model = {
        asset: {version: '2.0'},
        extensionsUsed: ['KHR_materials_unlit'],
        scene: 0,
        scenes: [{nodes: [0]}],
        nodes: [{mesh: 0}],
        meshes: [{primitives: [{attributes: {POSITION: 0}, material: 0}]}],
        materials: [redMaterial],
        animations: [{
            samplers: [{input: 1, output: 2, interpolation: 'LINEAR'}],
            channels: [{sampler: 0, target: {node: 0, path: 'translation'}}],
        }],
        accessors: [
            {bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [-1, -1, 0], max: [1, 1, 0]},
            {bufferView: 1, componentType: 5126, count: 3, type: 'SCALAR', min: [0], max: [1.2]},
            {bufferView: 2, componentType: 5126, count: 3, type: 'VEC3'},
        ],
        bufferViews,
        buffers: [{uri: 'motion.bin', byteLength: binary.length}],
    };
    return Buffer.from(zipSync({
        'scene/motion.gltf': strToU8(JSON.stringify(model)),
        'scene/motion.bin': binary,
    }));
}

export function skinnedGltf() {
    const {binary, bufferViews} = packBuffers([
        floats([-0.85, -0.65, 0, 0.85, -0.65, 0, 0, 0.85, 0]),
        // The base vertices belong to the stationary joint and only the tip belongs to the animated joint.
        Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]),
        floats([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
        floats([0, 0.6, 1.2]),
        floats([-0.8, 0, 0, 0.8, 0, 0, -0.8, 0, 0]),
    ]);
    return Buffer.from(JSON.stringify({
        asset: {version: '2.0'},
        extensionsUsed: ['KHR_materials_unlit'],
        scene: 0,
        scenes: [{nodes: [0, 1]}],
        nodes: [{mesh: 0, skin: 0}, {name: 'Base joint', children: [2]}, {name: 'Tip joint'}],
        skins: [{joints: [1, 2], skeleton: 1}],
        meshes: [{primitives: [{attributes: {POSITION: 0, JOINTS_0: 1, WEIGHTS_0: 2}, material: 0}]}],
        materials: [redMaterial],
        animations: [{
            samplers: [{input: 3, output: 4, interpolation: 'LINEAR'}],
            channels: [{sampler: 0, target: {node: 2, path: 'translation'}}],
        }],
        accessors: [
            {bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [-0.85, -0.65, 0], max: [0.85, 0.85, 0]},
            {bufferView: 1, componentType: 5121, count: 3, type: 'VEC4'},
            {bufferView: 2, componentType: 5126, count: 3, type: 'VEC4'},
            {bufferView: 3, componentType: 5126, count: 3, type: 'SCALAR', min: [0], max: [1.2]},
            {bufferView: 4, componentType: 5126, count: 3, type: 'VEC3'},
        ],
        bufferViews,
        buffers: [{uri: `data:application/octet-stream;base64,${binary.toString('base64')}`, byteLength: binary.length}],
    }));
}
