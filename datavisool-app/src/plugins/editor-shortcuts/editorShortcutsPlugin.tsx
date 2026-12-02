/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {lazy, Suspense, useEffect} from 'react';
import {IconHelp, IconKeyboard} from '@datavisool/icons';
import {observable, reaction, runInAction} from 'mobx';
import {observer} from 'mobx-react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {editorProjectActionsKey} from '@datavisool/sdk/plugin/contracts/editorProjectActions';
import {editorLayoutKey, type EditorShortcutViewProps} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {editorShortcutsKey} from '@datavisool/sdk/plugin/contracts/editorShortcuts';
import {ShortcutStore} from './core/ShortcutStore.ts';
import {ShortcutContext} from './ShortcutContext.ts';
import {createShortcutEffects} from './shortcutEffects.ts';
import {editorCanvasKey} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import {editorHistoryKey} from '@datavisool/sdk/plugin/contracts/editorHistory';

export function createEditorShortcutsPlugin(): Plugin {
    return {
        id: 'editor-shortcuts',
        version: '0.1.0',
        requires: [editorCanvasKey, editorLayoutKey, editorHistoryKey, editorProjectActionsKey],
        provides: [editorShortcutsKey],
        activate(context) {
            const editorCanvas = context.get(editorCanvasKey);
            const editorLayout = context.get(editorLayoutKey);
            const editorProjectActions = context.get(editorProjectActionsKey);
            const store = new ShortcutStore();
            const effects = createShortcutEffects();
            const value = {store, effects, readCanvasInput: () => editorCanvas.readInputContext()};
            const helpOpen = observable.box(false);
            let accepting = true;
            const setHelpOpen = (open: boolean) => runInAction(() => helpOpen.set(open));
            const openHelp = () => { if (accepting) setHelpOpen(true); };
            const toggleHelp = () => { if (accepting) setHelpOpen(!helpOpen.get()); };
            const closeHelp = () => setHelpOpen(false);
            context.provide(editorShortcutsKey, {
                registerHandler(actionId, handler) {
                    if (!accepting) throw new Error('The shortcuts plugin is stopping.');
                    return store.registerHandler(actionId, event =>
                        effects.run(() => handler(event)).catch(error => console.error('执行快捷键操作失败', error)));
                },
            });
            context.onStop({
                pause() { accepting = false; store.pause(); effects.pause(); },
                async prepare() {
                    await effects.waitForTasks();
                    if (store.saveState === 'error') await store.retrySave();
                    else await store.flushPendingSave();
                    if (store.saveError) throw new Error(`保存快捷键配置失败：${store.saveError}`);
                },
                cancel() { accepting = true; store.resume(); effects.resume(); },
            });
            context.onDispose(() => { accepting = false; closeHelp(); });
            context.onDispose(() => store.dispose());
            context.onDispose(() => effects.dispose());
            context.onDispose(effects.register(() => editorCanvas.registerShortcutInput({
                isActive: (id, event) => store.isActive(id, event),
                isActiveWithExactModifiers: (id, event) => store.isActiveWithExactModifiers(id, event),
                subscribePressedState: listener => reaction(
                    () => [store.pressedStateVersion, store.capturingActionId, [...store.overrides]] as const,
                    listener,
                ),
            })));
            const ShortcutHelp = lazy(() => import('./ShortcutHelp.tsx'));
            context.onDispose(editorLayout.registerView('shortcuts', lazy(async () => {
                const {default: KeyboardBindings} = await import('./KeyboardBindings.tsx');
                const ShortcutsView = observer(({saveThrottled}: EditorShortcutViewProps) => {
                    useEffect(() => closeHelp, []);
                    return <ShortcutContext.Provider value={value}>
                        <KeyboardBindings canvas={editorCanvas} toggleHelp={toggleHelp} saveThrottled={saveThrottled}/>
                        {helpOpen.get() && <Suspense fallback={null}><ShortcutHelp onClose={closeHelp}/></Suspense>}
                    </ShortcutContext.Provider>;
                });
                return {default: ShortcutsView};
            })));
            context.onDispose(editorProjectActions.registerProjectMenuItem({
                id: 'shortcut-help',
                label: '快捷键说明',
                order: 40,
                icon: <IconKeyboard size={17}/>,
                onSelect: openHelp,
            }));
            const ShortcutHelpToolbarButton = () => {
                const uiTranslate = useDataVisoolUITranslate();
                return <button type="button" className="workspace-icon-button"
                aria-label={uiTranslate("快捷键帮助")} title={uiTranslate("帮助与快捷键")}
                onClick={openHelp}>
                <IconHelp size={18}/>
            </button>;
            };
            context.onDispose(editorLayout.registerToolbarItem({
                id: 'shortcut-help',
                group: 'history',
                order: 51,
                groupClassName: 'workspace-toolbar-history',
                dividerClassName: 'workspace-toolbar-history-divider',
                View: ShortcutHelpToolbarButton,
            }));
        },
    };
}
