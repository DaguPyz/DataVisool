/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {BrowserContext, Locator} from '@playwright/test';
import {glb} from './triangle-model';

export const mapLibreStyleUrl = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';

const modelEnvironment = Buffer.concat([
    Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 2 +X 4\n'),
    Buffer.from(Array.from({length: 8}, () => [128, 128, 128, 129]).flat()),
]);

export async function routeLocalComponentAssets(context: BrowserContext, baseURL: string, type?: string) {
    const origin = new URL(baseURL).origin;
    await context.route(url => ['http:', 'https:'].includes(url.protocol) && url.origin !== origin, route => route.abort());
    const headers = {'access-control-allow-origin': '*'};
    if (type === 'ThreeModel') {
        await context.route('https://threejs.org/examples/models/gltf/Parrot.glb', route => route.fulfill({headers, body: glb}));
        await context.route('**/potsdamer_platz_1k.hdr', route => route.fulfill({headers, body: modelEnvironment}));
    }
    if (type === 'MapLibreGis') {
        await context.route(mapLibreStyleUrl, route => route.fulfill({headers, json: {
            version: 8, sources: {}, layers: [{id: 'base', type: 'background', paint: {'background-color': '#253448'}}],
        }}));
    }
}

export function measureRedMesh(canvas: Locator, frameCount = 1) {
    return canvas.evaluate(async (element, frameCount) => {
        const source = element as HTMLCanvasElement;
        const probe = document.createElement('canvas');
        probe.width = 128;
        probe.height = 96;
        const context = probe.getContext('2d', {willReadFrequently: true})!;
        const centers: number[] = [];
        let maxPixels = 0;
        let maxGrayPixels = 0;
        let maxNeutralPixels = 0;
        let neutralMean: number | null = null;
        for (let frame = 0; frame < frameCount; frame++) {
            await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
            context.clearRect(0, 0, probe.width, probe.height);
            context.drawImage(source, 0, 0, probe.width, probe.height);
            const {data} = context.getImageData(0, 0, probe.width, probe.height);
            let pixels = 0;
            let grayPixels = 0;
            let neutralPixels = 0;
            let neutralBrightness = 0;
            let x = 0;
            for (let index = 0; index < data.length; index += 4) {
                const [red, green, blue, alpha] = data.subarray(index, index + 4);
                if (alpha < 180) continue;
                if (red >= 95 && red >= Math.max(green, blue) + 50) {
                    pixels++;
                    x += (index / 4) % probe.width;
                } else if (Math.max(red, green, blue) - Math.min(red, green, blue) < 30) {
                    neutralPixels++;
                    neutralBrightness += (red + green + blue) / 3;
                    if (red >= 100) grayPixels++;
                }
            }
            maxPixels = Math.max(maxPixels, pixels);
            maxGrayPixels = Math.max(maxGrayPixels, grayPixels);
            if (neutralPixels > maxNeutralPixels) {
                maxNeutralPixels = neutralPixels;
                neutralMean = Math.round(neutralBrightness / neutralPixels);
            }
            if (pixels >= 40) centers.push(x / pixels);
        }
        return {
            pixels: maxPixels,
            grayPixels: maxGrayPixels,
            neutralPixels: maxNeutralPixels,
            neutralMean,
            centerX: centers.at(-1) ?? null,
            movement: centers.length === 0 ? 0 : Math.max(...centers) - Math.min(...centers),
        };
    }, frameCount);
}
