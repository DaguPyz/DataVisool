/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import type {EditorLayoutApi} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {layoutResolvedKey} from '@datavisool/sdk/plugin/contracts/layout';
import {createInspectorStore} from '@/plugins/editor-inspector/InspectorStore.ts';
import {createDataVisoolEditorPlugin} from '@/plugins/datavisool-editor/dataVisoolEditorPlugin.tsx';

function createShellHarness(regionRules?: EditorLayoutApi['regionRules']) {
    const disposers: Array<() => void> = [];
    const stops: Array<{pause?(): void; cancel?(): void}> = [];
    let shell: any;
    const routes = {dispose: vi.fn()};
    createDataVisoolEditorPlugin().activate({
        editProjectLoader: {},
        layout: {resolveLayout: () => ({regionRules})},
        router: {registerRoutes: () => routes},
        provide: (id: string, service: unknown) => { if (id === 'editorShell') shell = service; },
        on: (key: unknown, listener: (event: {sceneId: 'editor'}) => void) => {
            if (key === layoutResolvedKey) listener({sceneId: 'editor'});
            return () => {};
        },
        onDispose: (dispose: () => void) => { disposers.push(dispose); },
        onStop: (stop: {pause?(): void; cancel?(): void}) => { stops.push(stop); },
    } as never);
    shell.registerView('dock', () => null, 'test-dock');
    shell.registerDockPanel({id: 'components', Panel: () => null});
    return {shell, stops, dispose: () => disposers.reverse().forEach(dispose => dispose())};
}

describe('narrow editor panel exclusivity', () => {
    let harness: ReturnType<typeof createShellHarness>;
    let inspectorStore: ReturnType<typeof createInspectorStore>;

    beforeEach(() => {
        vi.stubGlobal('innerWidth', 959);
        harness = createShellHarness();
        inspectorStore = createInspectorStore();
        inspectorStore.setPanelOrderProvider(harness.shell.nextPanelOpenOrder);
    });

    afterEach(() => {
        harness.dispose();
        inspectorStore.dispose();
        vi.unstubAllGlobals();
    });

    const registerInspectorSidePanel = () => harness.shell.registerSidePanel({
        id: 'inspector',
        side: 'right',
        readState: () => ({open: inspectorStore.panelOpen, order: inspectorStore.panelOpenOrder}),
        close: (restoreFocus: boolean) => inspectorStore.setContentVisible(false, restoreFocus),
    });

    test('keeps the panel opened most recently when the viewport is narrow', () => {
        harness.shell.openDockPanel('components');
        registerInspectorSidePanel();
        inspectorStore.setContentVisible(true, false);

        expect(harness.shell.isDockPanelOpen('components')).toBe(false);
        expect(inspectorStore.panelOpen).toBe(true);
    });

    test('keeps the left panel when it was opened most recently', () => {
        registerInspectorSidePanel();
        inspectorStore.setContentVisible(true, false);
        harness.shell.openDockPanel('components');

        expect(harness.shell.isDockPanelOpen('components')).toBe(true);
        expect(inspectorStore.panelOpen).toBe(false);
    });

    test('allows both panels to stay open at the wide-screen breakpoint', () => {
        vi.stubGlobal('innerWidth', 960);
        harness.shell.openDockPanel('components');
        registerInspectorSidePanel();
        inspectorStore.setContentVisible(true, false);

        expect(harness.shell.isDockPanelOpen('components')).toBe(true);
        expect(inspectorStore.panelOpen).toBe(true);
    });

    test('keeps a later registration when an old disposer is called twice', () => {
        const panel = {id: 'layers', Panel: () => null};
        const withdrawOld = harness.shell.registerDockPanel(panel);
        harness.shell.openDockPanel('layers');
        withdrawOld();
        expect(harness.shell.isDockPanelOpen('layers')).toBe(false);

        harness.shell.registerDockPanel(panel);
        harness.shell.openDockPanel('layers');
        withdrawOld();
        expect(harness.shell.isDockPanelOpen('layers')).toBe(true);
    });

    test('withdrawing an unselected dock keeps the selected dock and its open panel', () => {
        const removeOther = harness.shell.registerView('dock', () => null, {pluginId: 'other-dock', priority: -1});
        expect(() => harness.shell.registerView('dock', () => null, 'other-dock')).toThrow(/already registered/);
        harness.shell.openDockPanel('components');
        removeOther();
        expect(harness.shell.isDockPanelOpen('components')).toBe(true);
    });

    test('pauses new opens and resumes the existing dock when stopping is cancelled', () => {
        harness.stops.forEach(stop => stop.pause?.());
        expect(harness.shell.openDockPanel('components')).toBe(false);
        expect(() => harness.shell.registerDockPanel({id: 'late', Panel: () => null})).toThrow();
        harness.stops.forEach(stop => stop.cancel?.());
        expect(harness.shell.openDockPanel('components')).toBe(true);
    });

    test('does not carry dock visibility into another activation', () => {
        harness.shell.openDockPanel('components');
        const next = createShellHarness();
        try {
            expect(next.shell.isDockPanelOpen('components')).toBe(false);
            harness.dispose();
            expect(harness.shell.openDockPanel('components')).toBe(false);
            expect(() => harness.shell.registerDockPanel({id: 'late', Panel: () => null})).toThrow();
            expect(next.shell.openDockPanel('components')).toBe(true);
        } finally { next.dispose(); }
    });
});

describe('editor region selection', () => {
    test.each([false, true])('selects by priority then ID and promotes remaining candidates (reverse order %s)', reverse => {
        const {shell, dispose} = createShellHarness();
        try {
            const basic = () => null;
            const alpha = () => null;
            const zeta = () => null;
            const removeBasic = shell.registerView('toolbar', basic, {pluginId: 'basic', priority: 10});
            expect(shell.readView('toolbar')).toBe(basic);
            const tied = [{id: 'alpha', view: alpha}, {id: 'zeta', view: zeta}];
            const remove = new Map<string, () => void>();
            for (const {id, view} of reverse ? tied.reverse() : tied) {
                remove.set(id, shell.registerView('toolbar', view, {pluginId: id, priority: 20}));
            }
            expect(shell.readView('toolbar')).toBe(alpha);
            remove.get('alpha')!();
            expect(shell.readView('toolbar')).toBe(zeta);
            remove.get('zeta')!();
            expect(shell.readView('toolbar')).toBe(basic);
            removeBasic();
            expect(shell.readView('toolbar')).toBeUndefined();
        } finally { dispose(); }
    });

    test('a layout scores new candidates and keeps their declared priority when its rule cannot score them', () => {
        const {shell, dispose} = createShellHarness({toolbar: ({priority, variant}) => {
            if (!variant) throw new Error('Missing variant');
            return variant === 'compact' ? priority + 20 : NaN;
        }});
        try {
            const standard = () => null;
            const compact = () => null;
            const later = () => null;
            shell.registerView('toolbar', standard, {pluginId: 'standard', priority: 10, variant: 'standard'});
            const removeCompact = shell.registerView('toolbar', compact, {pluginId: 'compact', priority: 0, variant: 'compact'});
            expect(shell.readView('toolbar')).toBe(compact);
            const removeLater = shell.registerView('toolbar', later, {pluginId: 'new', priority: 30});
            expect(shell.readView('toolbar')).toBe(later);
            expect(() => shell.registerView('toolbar', standard, {pluginId: 'bad', priority: NaN})).toThrow(/finite priority/);
            removeLater();
            removeCompact();
            expect(shell.readView('toolbar')).toBe(standard);
        } finally { dispose(); }
    });

    test('legacy unnamed and ID-only registrations have priority zero and old cleanup is idempotent', () => {
        const {shell, dispose} = createShellHarness();
        try {
            const unnamed = () => null;
            const named = () => null;
            const removeUnnamed = shell.registerView('toolbar', unnamed);
            shell.registerView('toolbar', named, 'basic');
            expect(shell.readView('toolbar')).toBe(unnamed);
            const removeHigher = shell.registerView('toolbar', named, {pluginId: 'higher', priority: 1});
            expect(shell.readView('toolbar')).toBe(named);
            removeHigher();
            removeUnnamed();
            shell.registerView('toolbar', unnamed);
            removeUnnamed();
            expect(shell.readView('toolbar')).toBe(unnamed);
        } finally { dispose(); }
    });
});
