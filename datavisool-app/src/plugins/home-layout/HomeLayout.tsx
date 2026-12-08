/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {Suspense, useEffect, useId, useRef, useState, useSyncExternalStore} from 'react';
import {IconChevronLeft, IconChevronRight} from '@datavisool/icons';
import {Loading} from '@datavisool/ui';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {createWorkbenchRegionRegistry, WorkbenchRouteViewProps} from '@datavisool/sdk/plugin/contracts/workbenchLayout';
import './HomeLayout.less';
import './WorkbenchTransition.less';

const compactQuery = '(max-width: 1023px)';

function subscribeCompact(listener: () => void) {
    const query = window.matchMedia(compactQuery);
    query.addEventListener('change', listener);
    return () => query.removeEventListener('change', listener);
}

function getCompact() {
    return window.matchMedia(compactQuery).matches;
}

interface HomeLayoutProps extends WorkbenchRouteViewProps {
    readonly regions: ReturnType<typeof createWorkbenchRegionRegistry>;
    readonly canNavigate: () => boolean;
}

export default function HomeLayout({regions, canNavigate, outlet, location}: HomeLayoutProps) {
    const {logo, navigation, account, content} = useSyncExternalStore(regions.subscribe, regions.getSnapshot);
    const autoCompact = useSyncExternalStore(subscribeCompact, getCompact);
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
    const navigationSupportsCompact = navigation?.supportsCompact === true;
    const compact = navigation ? navigationSupportsCompact && (autoCompact || sidebarCollapsed) : autoCompact;
    const sidebarId = useId();
    const tx = useDataVisoolUITranslate();
    const toggleLabel = tx(compact ? '展开侧栏' : '收起侧栏');
    const ToggleIcon = compact ? IconChevronRight : IconChevronLeft;
    const cancelPendingTransition = useRef<() => void>();
    const leaveTimer = useRef<number>();
    const [routeStage, setRouteStage] = useState<'idle' | 'leaving' | 'entering'>('idle');

    useEffect(() => {
        setRouteStage('entering');
        const enterTimer = window.setTimeout(() => setRouteStage(prev => prev === 'entering' ? 'idle' : prev), 420);
        return () => {
            cancelPendingTransition.current?.();
            window.clearTimeout(leaveTimer.current);
            window.clearTimeout(enterTimer);
        };
    }, [location.key]);

    const runTransition = async (navigate: () => Promise<void>) => {
        if (!canNavigate()) return;
        cancelPendingTransition.current?.();
        window.clearTimeout(leaveTimer.current);
        setRouteStage('leaving');
        leaveTimer.current = window.setTimeout(() => {
            setRouteStage(prev => prev === 'leaving' ? 'idle' : prev);
        }, 340);

        const ready = await new Promise<boolean>(resolve => {
            const timer = window.setTimeout(() => {
                cancelPendingTransition.current = undefined;
                resolve(true);
            }, 260);
            cancelPendingTransition.current = () => {
                window.clearTimeout(timer);
                cancelPendingTransition.current = undefined;
                resolve(false);
            };
        });
        if (ready && canNavigate()) await navigate();
    };

    const routeInnerClassName = routeStage === 'idle' ? 'home-route-inner' : `home-route-inner is-${routeStage}`;

    return (
        <div className="datavisool-home">
            {(logo || navigation || account) && (
                <div className="home-left" data-compact={compact}>
                    {navigationSupportsCompact && !autoCompact && (
                        <button type="button" className="home-sidebar-toggle" title={toggleLabel}
                                aria-label={toggleLabel} aria-controls={sidebarId} aria-expanded={!compact}
                                onClick={() => setSidebarCollapsed(collapsed => !collapsed)}>
                            <ToggleIcon size={16} aria-hidden="true"/>
                        </button>
                    )}
                    <div id={sidebarId} className="home-side-card">
                        <div className="datavisool-home-body-left">
                            <div className="datavisool-home-menus">
                                {logo && <div className="sidebar-brand"><logo.View compact={compact}/></div>}
                                {navigation && <div className="workbench-navigation"><navigation.View compact={compact} runTransition={runTransition}/></div>}
                                {account && <div className="sidebar-footer"><account.View compact={compact}/></div>}
                            </div>
                        </div>
                    </div>
                </div>
            )}
            <div className="home-right">
                <div className="home-main-card">
                    <div className="home-content">
                        <div className="home-route">
                            <div key={location.key} className={routeInnerClassName}>
                                <Suspense fallback={<Loading/>}>
                                    {content ? <content.View outlet={outlet} location={location}/> : outlet}
                                </Suspense>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
