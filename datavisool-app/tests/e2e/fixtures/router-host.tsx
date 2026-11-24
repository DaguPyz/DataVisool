/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createAppPlugins} from '@/bootstrap/appPlugins.ts';
import {createAppRuntime, mountAppRuntime} from '@/bootstrap/createAppRuntime.ts';
import {useSyncExternalStore} from 'react';
import {layoutResolvedKey, type LayoutCandidate} from '@datavisool/sdk/plugin/contracts/layout';
import {createWorkbenchRegionRegistry, workbenchLayoutInterfaceVersion, type RegionRegistration} from '@datavisool/sdk/plugin/contracts/workbenchLayout';
import type {NavigationProps} from '@datavisool/sdk/plugin/contracts/navigation';
import {routeChangedKey} from '@datavisool/sdk/plugin/contracts/router';
import type {Plugin} from '@datavisool/sdk/plugin';

function createReportsPlugin(): Plugin {
    return {
        id: 'fixture-reports',
        version: '0.1.0',
        requires: ['router', 'workbenchPages'],
        provides: [],
        activate(context) {
            const {router, workbenchPages} = context;
            const events = document.createElement('output');
            events.id = 'route-events';
            document.body.append(events);
            context.onDispose(() => events.remove());
            context.on(routeChangedKey, location => {
                events.value = location.pathname + location.search + location.hash + ' ' + location.matchedRouteIds.join(' ');
            });

            const renderReports = (id?: string) => <section>
                <h1>Reports</h1>
                <button onClick={() => void router.navigate(workbenchPages.pathFor('reports', '7/2') + '?range=week#summary')}>
                    Open report
                </button>
                {id !== undefined && <h2>Report {id}</h2>}
            </section>;
            const registration = workbenchPages.registerPage({
                key: 'reports',
                render: () => renderReports(),
                renderDetail: ({id}) => renderReports(id),
                menu: {label: 'Reports', order: 200},
            });
            context.onStop(registration);
            context.onDispose(registration.dispose);
        },
    };
}

function createAlternateLayoutPlugin(
    pluginId: string, layoutId: string, priority: number, isDefault = false, fails = false,
): Plugin {
    return {
        id: pluginId,
        version: '0.1.0',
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
        version: '0.1.0',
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
        version: '0.1.0',
        requires: ['layout', 'router', 'session', 'workbenchPages'],
        provides: ['navigation'],
        activate(context) {
            const {router, session, workbenchPages} = context;
            function Navigation({runTransition}: NavigationProps) {
                const roles = session.getUserInfo()?.roles ?? [];
                const active = workbenchPages.getPageKey(router.getLocation());
                const visible = workbenchPages.getMenuEntries().filter(entry => !entry.roles || entry.roles.some(role => roles.includes(role)));
                return <nav aria-label="Alternate menu" style={{overflow: 'auto'}}>
                    {visible.map(({pageKey, label}) => (
                        <button key={pageKey} aria-current={active === pageKey ? 'page' : undefined}
                                onClick={() => {
                                    const navigate = () => router.navigate(workbenchPages.pathFor(pageKey));
                                    void (runTransition ? runTransition(navigate) : navigate());
                                }}>
                            {label}
                        </button>
                    ))}
                </nav>;
            }
            context.provide('navigation', {Navigation});
            let region: RegionRegistration | undefined;
            context.onDispose(context.on(layoutResolvedKey, ({sceneId}) => {
                if (sceneId === 'workbench') {
                    region = context.layout.resolveLayout('workbench').registerRegion('navigation', {
                        id: 'fixture-navigation', View: Navigation,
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
