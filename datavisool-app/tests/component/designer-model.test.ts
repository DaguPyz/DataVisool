/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {describe, expect, it} from 'vitest';
import {Visloom} from '@/visloom/index.ts';
import {createDesignerModelPlugin} from '@/plugins/designer-model/designerModelPlugin.ts';

describe('designer model snapshots', () => {
    it('saves nested layout changes with the owning loop layer and retains them after detaching the runtime', async () => {
        const app = new Visloom();
        await app.start([createDesignerModelPlugin()]);
        try {
            const project = app.get('designerModel').createProject();
            const parent = project.createScene();
            const child = project.createScene();
            parent.replaceLayerLayout({header: 'loop', tail: 'loop', layers: {loop: {id: 'loop', type: 'LoopContainer'}}});
            parent.replaceComponentConfigs({loop: {base: {id: 'loop'}, managerData: {}}});
            child.replaceLayerLayout({header: 'child', tail: 'child', layers: {child: {id: 'child', x: 15}}});
            const detach = parent.attachRepeatedScene('loop', child);
            const first = parent.snapshot();
            first.layerManager!.elemConfigs!.loop.managerData.layerManager.layerConfigs.child.x = 100;
            expect(parent.snapshot().layerManager?.elemConfigs?.loop.managerData.layerManager.layerConfigs.child.x).toBe(15);
            child.replaceLayerLayout({header: 'child', tail: 'child', layers: {child: {id: 'child', x: 21}}});
            child.dispose();
            detach();
            expect(parent.snapshot().layerManager?.elemConfigs?.loop.managerData.layerManager.layerConfigs.child.x).toBe(21);

            const replacement = project.createScene();
            replacement.replaceLayerLayout({layers: {nested: {id: 'nested', type: 'LoopContainer'}}});
            parent.attachRepeatedScene('loop', replacement);
            expect(() => replacement.attachRepeatedScene('nested', parent)).toThrow('父场景');
            parent.replaceLayerLayout({layers: {}});
            expect(parent.snapshot().layerManager?.elemConfigs).toEqual({});
            project.dispose();
        } finally {
            await app.stop();
        }
    });
});
