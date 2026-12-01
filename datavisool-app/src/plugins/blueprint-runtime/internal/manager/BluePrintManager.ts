/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {cloneDeep} from 'lodash';
import {loadBlueprintPages} from '@/shared/designer/blueprintPages.ts';
import {DesignerMode} from '@datavisool/sdk/types';
import type {IBluePrintManager, NodeInfoType} from '@datavisool/sdk/types';
import type {RuntimeBlueprintNodeController} from '../IBPTyps.ts';
import type {DesignerBlueprintPage} from '@datavisool/sdk/plugin/contracts/designerBlueprint';
import BluePrintPageManager from './BluePrintPageManager.ts';

export type CreateRuntimeBlueprintController = (type: string, config?: NodeInfoType) => RuntimeBlueprintNodeController | undefined;

/** Persisted blueprint pages and the runtime controllers instantiated for them. */
export default class BluePrintManager {
    public bpPageMangers: BluePrintPageManager[] = [];

    public init(data: IBluePrintManager[], mode: DesignerMode, createController?: CreateRuntimeBlueprintController): void {
        this.destroy();
        this.bpPageMangers = loadBlueprintPages(data).map(pageData => {
            const page = new BluePrintPageManager();
            page.init(cloneDeep(pageData));
            return page;
        });
        if (mode === DesignerMode.EDIT) return;
        try {
            for (const page of this.bpPageMangers) {
                for (const {type, id} of Object.values(page.bpNodeLayoutMap)) {
                    if (!id) continue;
                    const controller = type ? createController?.(type, cloneDeep(page.bpNodeConfigMap[id])) : undefined;
                    if (controller) page.bpNodeControllers[id] = controller;
                    else console.warn(`[BluePrintManager] missing blueprint controller for type="${type ?? ''}"`);
                }
            }
        } catch (error) {
            try { this.destroy(); }
            catch (cleanupError) { throw new AggregateError([error, cleanupError], 'Failed to initialize and clean up blueprint nodes.'); }
            throw error;
        }
    }

    /** Replace serialized graph data from the active editing-scene service. */
    public replacePages(pages: readonly IBluePrintManager[]): void {
        this.bpPageMangers.forEach(page => page.destroy());
        this.bpPageMangers = pages.map(pageData => {
            const page = new BluePrintPageManager();
            page.init(cloneDeep(pageData));
            return page;
        });
    }

    public getData(): DesignerBlueprintPage[] {
        return this.bpPageMangers.map(page => cloneDeep(page.getData()));
    }

    public destroy(): void {
        const errors: unknown[] = [];
        this.bpPageMangers.forEach(page => {
            try { page.destroy(); } catch (error) { errors.push(error); }
        });
        this.bpPageMangers = [];
        if (errors.length) throw new AggregateError(errors, 'Failed to destroy blueprint pages.');
    }
}
