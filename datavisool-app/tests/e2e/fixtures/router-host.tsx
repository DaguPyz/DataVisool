/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createAppPlugins} from '@/bootstrap/appPlugins.ts';
import {createAppRuntime, mountAppRuntime} from '@/bootstrap/createAppRuntime.ts';
import {useSyncExternalStore} from 'react';
import {layoutResolvedKey, type LayoutCandidate} from '@datavisool/sdk/plugin/contracts/layout';
import {createWorkbenchRegionRegistry, workbenchLayoutInterfaceVersion, type RegionRegistration} from '@datavisool/sdk/plugin/contracts/workbenchLayout';
import type {NavigationMenuEntry, NavigationProps} from '@datavisool/sdk/plugin/contracts/navigation';
import {homeRouteId, routeChangedKey} from '@datavisool/sdk/plugin/contracts/router';
import type {Plugin} from '@datavisool/sdk/plugin';

function createReportsPlugin(): Plugin {
    return {
        id: 'fixture-reports',
        requires: ['navigation', 'router'],
        provides: [],
        activate(context) {
            const router = context.router;
            const events = document.createElement('output');
            events.id = 'route-events';
            document.body.append(events);
            context.onDispose(() => events.remove());
            context.on(routeChangedKey, location => {
                events.value = location.pathname + location.search + location.hash + ' ' + location.matchedRouteIds.join(' ');
            });
            const registration = router.registerRoutes([
                {id: 'reports:detail', parentId: 'reports:list', path: ':id', render: ({params}) => <h2>Report {params.id}</h2>},
                {
                    id: 'reports:list',
                    parentId: homeRouteId,
                    path: 'reports',
                    render: ({outlet}) => <section>
                        <h1>Reports</h1>
                        <button onClick={() => void router.navigate(router.pathFor('reports:detail', {id: '7/2'}) + '?range=week#summary')}>
                            Open report
                        </button>
                        {outlet}
                    </section>,
                },
            ]);
            context.onStop(registration);
            context.onDispose(registration.dispose);
            const menus = context.navigation.registerMenuEntries([
                {routeId: 'reports:list', label: 'Reports', order: 200},
            ]);
            context.onStop(menus);
            context.onDispose(menus.dispose);
        },
    };
}

function createAlternateLayoutPlugin(
    pluginId: string, layoutId: string, priority: number, isDefault = false, fails = false,
): Plugin {
    return {
        id: pluginId,
        requires: ['layout'],
        provides: [],
        activate(context) {
            const candidate: LayoutCandidate<'workbench'> = {
                sceneId: 'workbench', layoutId, pluginId, priority, isDefault,
                interfaceVersion: workbenchLayoutInterfaceVersion,
                create() {
                    if (fails) throw new Error('Fixture layout initialization failed.');
                    const regions = createWorkbenchRegionRegistry();
                    return {
                        api: {
                            layoutId,
                            registerRegion: regions.registerRegion,
                            View({outlet, location}) {
                                const {logo, navigation, account, content} = useSyncExternalStore(regions.subscribe, regions.getSnapshot);
                                return (
                                    <div style={{display: 'grid', gridTemplateRows: '176px minmax(0, 1fr)', height: '100%'}}>
                                        <header style={{
                                            display: 'grid', gridTemplateColumns: 'minmax(0, 180px) minmax(0, 1fr) auto',
                                            gap: 16, padding: '0 16px', background: '#0b1222', alignItems: 'center',
                                        }}>
                                            {logo && <logo.View compact={false}/>}
                                            {navigation && <section aria-label="Alternate navigation" style={{maxHeight: '100%', overflow: 'auto'}}>
                                                <navigation.View/>
                                            </section>}
                                            {account && <account.View compact={true}/>}
                                        </header>
                                        <main aria-label="Alternate layout" style={{overflow: 'auto'}}>
                                            {content ? <content.View outlet={outlet} location={location}/> : outlet}
                                        </main>
                                    </div>
                                );
                            },
                        },
                        validateRegions: regions.validateRegions,
                    };
                },
            };
            context.onDispose(context.layout.registerLayout(candidate).dispose);
        },
    };
}

function createRegionConflictPlugin(): Plugin {
    return {
        id: 'fixture-region-conflict',
        requires: ['layout'],
        provides: [],
        activate(context) {
            const registrations: RegionRegistration[] = [];
            context.onDispose(context.on(layoutResolvedKey, ({sceneId}) => {
                if (sceneId !== 'workbench') return;
                const workbench = context.layout.resolveLayout('workbench');
                registrations.push(workbench.registerRegion('content', {
                    id: 'fixture-content', View: () => <p>Conflicting content</p>,
                }));
                registrations.push(workbench.registerRegion('logo', {
                    id: 'fixture-logo', View: () => <p>Conflicting logo</p>,
                }));
            }));
            context.onDispose(() => registrations.forEach(registration => registration.dispose()));
        },
    };
}

function createAlternateNavigationPlugin(): Plugin {
    return {
        id: 'fixture-navigation',
        requires: ['layout', 'router', 'session'],
        provides: ['navigation'],
        activate(context) {
            const router = context.router;
            const session = context.session;
            const entries = new Set<NavigationMenuEntry>();
            const navigation = {
                Navigation({runTransition}: NavigationProps) {
                    const roles = session.getUserInfo()?.roles ?? [];
                    const active = router.getLocation()?.matchedRouteIds ?? [];
                    const visible = [...entries].filter(entry => !entry.roles || entry.roles.some(role => roles.includes(role)));
                    return <nav aria-label="Alternate menu" style={{overflow: 'auto'}}>
                        {visible.map(({routeId, label}) => (
                            <button key={routeId} aria-current={active.includes(routeId) ? 'page' : undefined}
                                    onClick={() => {
                                        const navigate = () => router.navigate(router.pathFor(routeId));
                                        void (runTransition ? runTransition(navigate) : navigate());
                                    }}>
                                {label}
                            </button>
                        ))}
                    </nav>;
                },
                registerMenuEntries(items: readonly NavigationMenuEntry[]) {
                    for (const item of items) entries.add(item);
                    return {
                        prepare() {},
                        dispose() { for (const item of items) entries.delete(item); },
                    };
                },
            };
            context.provide('navigation', navigation);
            let region: RegionRegistration | undefined;
            context.onDispose(context.on(layoutResolvedKey, ({sceneId}) => {
                if (sceneId === 'workbench') {
                    region = context.layout.resolveLayout('workbench').registerRegion('navigation', {
                        id: 'fixture-navigation', View: navigation.Navigation,
                    });
                }
            }));
            context.onDispose(() => region?.dispose());
        },
    };
}

async function mountFixture() {
    const options = new URLSearchParams(window.location.search);
    const top = createAlternateLayoutPlugin('fixture-top', 'workbench.top', 20, true);
    const other = createAlternateLayoutPlugin('fixture-other', 'workbench.other', 20, true);
    const duplicate = createAlternateLayoutPlugin('fixture-duplicate', 'workbench.top', 30);
    const failed = createAlternateLayoutPlugin('fixture-fails', 'workbench.fails', 40, false, true);
    const reserved = createAlternateLayoutPlugin('fixture-reserved', 'workbench.classic', 100);
    const scenario = options.get('layout');
    const preferences: Record<string, string> = {
        alternate: 'workbench.top', unknown: 'workbench.missing', duplicate: 'workbench.top',
        rejected: 'workbench.fails', classic: 'workbench.classic',
    };
    const choices: Record<string, Plugin[]> = {
        alternate: [top, other], unknown: [top], duplicate: [top, duplicate],
        tie: [top, other], rejected: [failed, top], unavailable: [failed, reserved], classic: [top],
        conflict: [top, createRegionConflictPlugin()],
    };
    const preference = preferences[scenario ?? ''];
    const candidates = choices[scenario ?? ''] ?? [];
    if (options.has('reverse')) candidates.reverse();

    const plugins = createAppPlugins({workbench: preference}).map(plugin => {
        if (options.get('navigation') === 'alternate' && plugin.provides.includes('navigation')) return createAlternateNavigationPlugin();
        return plugin;
    });
    const runtime = await createAppRuntime([createReportsPlugin(), ...plugins, ...candidates]);
    await mountAppRuntime(runtime, document.getElementById('root')!);
    Object.assign(window, {readLayoutDiagnostics: runtime.get('layout').getDiagnostics});
}

void mountFixture();
