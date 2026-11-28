/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import type {EditorLayoutApi} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {layoutResolvedKey} from '@datavisool/sdk/plugin/contracts/layout';
import {createInspectorStore} from '@/plugins/editor-inspector/InspectorStore.ts';
import {createEditorLayoutPlugin} from '@/plugins/editor-layout/editorLayoutPlugin.tsx';

function createLayoutHarness(regionRules?: EditorLayoutApi['regionRules']) {
    const disposers: Array<() => void> = [];
    const stops: Array<{pause?(): void; cancel?(): void}> = [];
    let editorLayout: any;
    createEditorLayoutPlugin().activate({
        layout: {resolveLayout: () => ({regionRules})},
        provide: (id: string, service: unknown) => { if (id === 'editorLayout') editorLayout = service; },
        on: (key: unknown, listener: (event: {sceneId: 'editor'}) => void) => {
            if (key === layoutResolvedKey) listener({sceneId: 'editor'});
            return () => {};
        },
        onDispose: (dispose: () => void) => { disposers.push(dispose); },
        onStop: (stop: {pause?(): void; cancel?(): void}) => { stops.push(stop); },
    } as never);
    editorLayout.registerView('dock', () => null, 'test-dock');
    editorLayout.registerDockPanel({id: 'components', Panel: () => null});
    return {editorLayout, stops, dispose: () => disposers.reverse().forEach(dispose => dispose())};
}

describe('narrow editor panel exclusivity', () => {
    let harness: ReturnType<typeof createLayoutHarness>;
    let inspectorStore: ReturnType<typeof createInspectorStore>;

    beforeEach(() => {
        vi.stubGlobal('innerWidth', 959);
        harness = createLayoutHarness();
        inspectorStore = createInspectorStore();
        inspectorStore.setPanelOrderProvider(harness.editorLayout.nextPanelOpenOrder);
    });

    afterEach(() => {
        harness.dispose();
        inspectorStore.dispose();
        vi.unstubAllGlobals();
    });

    const registerInspectorSidePanel = () => harness.editorLayout.registerSidePanel({
        id: 'inspector',
        side: 'right',
        readState: () => ({open: inspectorStore.panelOpen, order: inspectorStore.panelOpenOrder}),
        close: (restoreFocus: boolean) => inspectorStore.setContentVisible(false, restoreFocus),
    });

    test('keeps the panel opened most recently when the viewport is narrow', () => {
        harness.editorLayout.openDockPanel('components');
        registerInspectorSidePanel();
        inspectorStore.setContentVisible(true, false);

        expect(harness.editorLayout.isDockPanelOpen('components')).toBe(false);
        expect(inspectorStore.panelOpen).toBe(true);
    });

    test('keeps the left panel when it was opened most recently', () => {
        registerInspectorSidePanel();
        inspectorStore.setContentVisible(true, false);
        harness.editorLayout.openDockPanel('components');

        expect(harness.editorLayout.isDockPanelOpen('components')).toBe(true);
        expect(inspectorStore.panelOpen).toBe(false);
    });

    test('allows both panels to stay open at the wide-screen breakpoint', () => {
        vi.stubGlobal('innerWidth', 960);
        harness.editorLayout.openDockPanel('components');
        registerInspectorSidePanel();
        inspectorStore.setContentVisible(true, false);

        expect(harness.editorLayout.isDockPanelOpen('components')).toBe(true);
        expect(inspectorStore.panelOpen).toBe(true);
    });

    test('keeps a later registration when an old disposer is called twice', () => {
        const panel = {id: 'layers', Panel: () => null};
        const withdrawOld = harness.editorLayout.registerDockPanel(panel);
        harness.editorLayout.openDockPanel('layers');
        withdrawOld();
        expect(harness.editorLayout.isDockPanelOpen('layers')).toBe(false);

        harness.editorLayout.registerDockPanel(panel);
        harness.editorLayout.openDockPanel('layers');
        withdrawOld();
        expect(harness.editorLayout.isDockPanelOpen('layers')).toBe(true);
    });

    test('withdrawing an unselected dock keeps the selected dock and its open panel', () => {
        const removeOther = harness.editorLayout.registerView('dock', () => null, {pluginId: 'other-dock', priority: -1});
        expect(() => harness.editorLayout.registerView('dock', () => null, 'other-dock')).toThrow(/already registered/);
        harness.editorLayout.openDockPanel('components');
        removeOther();
        expect(harness.editorLayout.isDockPanelOpen('components')).toBe(true);
    });

    test('pauses new opens and resumes the existing dock when stopping is cancelled', () => {
        harness.stops.forEach(stop => stop.pause?.());
        expect(harness.editorLayout.openDockPanel('components')).toBe(false);
        expect(() => harness.editorLayout.registerDockPanel({id: 'late', Panel: () => null})).toThrow();
        harness.stops.forEach(stop => stop.cancel?.());
        expect(harness.editorLayout.openDockPanel('components')).toBe(true);
    });

    test('does not carry dock visibility into another activation', () => {
        harness.editorLayout.openDockPanel('components');
        const next = createLayoutHarness();
        try {
            expect(next.editorLayout.isDockPanelOpen('components')).toBe(false);
            harness.dispose();
            expect(harness.editorLayout.openDockPanel('components')).toBe(false);
            expect(() => harness.editorLayout.registerDockPanel({id: 'late', Panel: () => null})).toThrow();
            expect(next.editorLayout.openDockPanel('components')).toBe(true);
        } finally { next.dispose(); }
    });
});

describe('editor region selection', () => {
    test.each([false, true])('selects by priority then ID and promotes remaining candidates (reverse order %s)', reverse => {
        const {editorLayout, dispose} = createLayoutHarness();
        try {
            const basic = () => null;
            const alpha = () => null;
            const zeta = () => null;
            const removeBasic = editorLayout.registerView('toolbar', basic, {pluginId: 'basic', priority: 10});
            expect(editorLayout.readView('toolbar')).toBe(basic);
            const tied = [{id: 'alpha', view: alpha}, {id: 'zeta', view: zeta}];
            const remove = new Map<string, () => void>();
            for (const {id, view} of reverse ? tied.reverse() : tied) {
                remove.set(id, editorLayout.registerView('toolbar', view, {pluginId: id, priority: 20}));
            }
            expect(editorLayout.readView('toolbar')).toBe(alpha);
            remove.get('alpha')!();
            expect(editorLayout.readView('toolbar')).toBe(zeta);
            remove.get('zeta')!();
            expect(editorLayout.readView('toolbar')).toBe(basic);
            removeBasic();
            expect(editorLayout.readView('toolbar')).toBeUndefined();
        } finally { dispose(); }
    });

    test('a layout scores new candidates and keeps their declared priority when its rule cannot score them', () => {
        const {editorLayout, dispose} = createLayoutHarness({toolbar: ({priority, variant}) => {
            if (!variant) throw new Error('Missing variant');
            return variant === 'compact' ? priority + 20 : NaN;
        }});
        try {
            const standard = () => null;
            const compact = () => null;
            const later = () => null;
            editorLayout.registerView('toolbar', standard, {pluginId: 'standard', priority: 10, variant: 'standard'});
            const removeCompact = editorLayout.registerView('toolbar', compact, {pluginId: 'compact', priority: 0, variant: 'compact'});
            expect(editorLayout.readView('toolbar')).toBe(compact);
            const removeLater = editorLayout.registerView('toolbar', later, {pluginId: 'new', priority: 30});
            expect(editorLayout.readView('toolbar')).toBe(later);
            expect(() => editorLayout.registerView('toolbar', standard, {pluginId: 'bad', priority: NaN})).toThrow(/finite priority/);
            removeLater();
            removeCompact();
            expect(editorLayout.readView('toolbar')).toBe(standard);
        } finally { dispose(); }
    });

    test('legacy unnamed and ID-only registrations have priority zero and old cleanup is idempotent', () => {
        const {editorLayout, dispose} = createLayoutHarness();
        try {
            const unnamed = () => null;
            const named = () => null;
            const removeUnnamed = editorLayout.registerView('toolbar', unnamed);
            editorLayout.registerView('toolbar', named, 'basic');
            expect(editorLayout.readView('toolbar')).toBe(unnamed);
            const removeHigher = editorLayout.registerView('toolbar', named, {pluginId: 'higher', priority: 1});
            expect(editorLayout.readView('toolbar')).toBe(named);
            removeHigher();
            removeUnnamed();
            editorLayout.registerView('toolbar', unnamed);
            removeUnnamed();
            expect(editorLayout.readView('toolbar')).toBe(unnamed);
        } finally { dispose(); }
    });
});
