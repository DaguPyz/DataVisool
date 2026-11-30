/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {observable, runInAction, type IObservableValue} from 'mobx';
import type {ICanvasManager, ILayerItem} from '@datavisool/sdk/types';
import type {DesignerEditingCanvasOptions, DesignerEditingScene} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import type {EditorCanvasControls} from '@datavisool/sdk/plugin/contracts/editorCanvas';

type CanvasInteractionOptions = Pick<EditorCanvasControls, 'enableAdsorption' | 'enableEvent'>;
type EditorCanvasOptionsSnapshot = DesignerEditingCanvasOptions & Partial<CanvasInteractionOptions>;

interface EditorCanvasSceneSnapshot {
    readonly scene: DesignerEditingScene;
    readonly version: number;
    readonly name?: string;
    readonly layers: Readonly<Record<string, ILayerItem>>;
    readonly canvas: Readonly<ICanvasManager>;
    readonly options: DesignerEditingCanvasOptions;
    readonly interaction: IObservableValue<CanvasInteractionOptions>;
}

const EMPTY_LAYERS: Readonly<Record<string, ILayerItem>> = Object.freeze({});
const EMPTY_OPTIONS: EditorCanvasOptionsSnapshot = Object.freeze({});

/** Mirrors the active scene model and owns per-canvas interaction settings. */
export class EditorCanvasSceneStore {
    private readonly snapshot = observable.box<EditorCanvasSceneSnapshot | undefined>(undefined, {deep: false});
    private readonly revisionBox = observable.box(0);
    private interactionByCanvas = new WeakMap<object, IObservableValue<CanvasInteractionOptions>>();

    constructor(
        private readonly readScene: () => DesignerEditingScene | undefined,
        private readonly isSceneActive: () => boolean,
        private readonly canEdit: () => boolean,
    ) {}

    get revision(): number { return this.revisionBox.get(); }

    refresh(): void {
        const scene = this.isSceneActive() ? this.readScene() : undefined;
        const source = scene?.layers.read();
        if (!scene || !scene.identity || !source || source.sceneIdentity !== scene.identity
            || source.sceneVersion !== scene.version || !scene.isActive()) {
            runInAction(() => {
                this.snapshot.set(undefined);
                this.revisionBox.set(this.revisionBox.get() + 1);
            });
            return;
        }
        const options = scene.readCanvasOptions() ?? EMPTY_OPTIONS;
        let interaction = this.interactionByCanvas.get(scene.canvasIdentity);
        if (!interaction) {
            interaction = observable.box<CanvasInteractionOptions>({enableEvent: false, enableAdsorption: true}, {deep: false});
            this.interactionByCanvas.set(scene.canvasIdentity, interaction);
        }
        const canvasInteraction = interaction;
        runInAction(() => {
            this.snapshot.set(Object.freeze({
                scene,
                version: scene.version,
                name: scene.name,
                layers: source.layers as Readonly<Record<string, ILayerItem>>,
                canvas: source.canvas,
                options: Object.freeze({...options}),
                interaction: canvasInteraction,
            }));
            this.revisionBox.set(this.revisionBox.get() + 1);
        });
    }

    reset(): void {
        this.interactionByCanvas = new WeakMap();
        runInAction(() => {
            this.snapshot.set(undefined);
            this.revisionBox.set(this.revisionBox.get() + 1);
        });
    }

    readLayerConfigs(): Readonly<Record<string, ILayerItem>> {
        this.revisionBox.get();
        return this.snapshot.get()?.layers ?? EMPTY_LAYERS;
    }

    readCanvasConfig(): Readonly<ICanvasManager> | undefined {
        this.revisionBox.get();
        return this.snapshot.get()?.canvas;
    }

    readOptions(): EditorCanvasOptionsSnapshot {
        this.revisionBox.get();
        const active = this.snapshot.get();
        return active && active.scene === this.readScene()
            ? {...active.options, ...active.interaction.get()}
            : EMPTY_OPTIONS;
    }

    readName(): string | undefined {
        this.revisionBox.get();
        return this.snapshot.get()?.name;
    }

    readVersion(): number {
        this.revisionBox.get();
        return this.snapshot.get()?.version ?? -1;
    }

    updateOptions(patch: Partial<CanvasInteractionOptions>): boolean {
        if (!this.canEdit() || !patch) return false;
        const scene = this.readScene();
        const current = this.snapshot.get();
        if (!scene || !current || current.scene !== scene || current.version !== scene.version) return false;
        const previous = current.interaction.get();
        runInAction(() => current.interaction.set({
            enableEvent: typeof patch.enableEvent === 'boolean' ? patch.enableEvent : previous.enableEvent,
            enableAdsorption: typeof patch.enableAdsorption === 'boolean' ? patch.enableAdsorption : previous.enableAdsorption,
        }));
        return true;
    }
}
