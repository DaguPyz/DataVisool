/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {Suspense, useEffect, useState, useSyncExternalStore} from 'react';
import {Loading, Menu} from '@datavisool/ui';
import type {SettingsSection} from '@datavisool/sdk/plugin/contracts/settings';
import type {I18nBinding} from '@datavisool/sdk/plugin/contracts/i18n';
import workbench from '@/shared/workbench/WorkbenchManagement.module.less';
import styles from './Setting.module.less';

interface SettingsProps extends I18nBinding {
    sections: readonly SettingsSection[];
}

export default function Setting({sections, i18n, subscribeLocale}: SettingsProps) {
    useSyncExternalStore(subscribeLocale, i18n.getLocale);
    const tx = i18n.translate;
    const [selectedId, setSelectedId] = useState<string | undefined>(sections[0]?.id);
    const active = sections.find(section => section.id === selectedId) ?? sections[0];
    useEffect(() => { setSelectedId(active?.id); }, [active?.id]);

    return (
        <div className={workbench.page}>
            <main className={styles.panel}>
                {active ? (
                    <>
                        <Menu
                            className={styles.navCard}
                            mode="inline"
                            ariaLabel={tx('设置')}
                            selectedKeys={[active.id]}
                            onClick={({key}) => setSelectedId(key)}
                            items={sections.map(({id, icon, title}) => ({key: id, icon, label: tx(title)}))}
                        />
                        <section className={styles.contentCard} aria-labelledby="workbench-setting-heading">
                            <header className={styles.sectionHead}>
                                <h1 id="workbench-setting-heading" className={styles.sectionTitle}>{tx(active.title)}</h1>
                                {active.subtitle && <p>{tx(active.subtitle)}</p>}
                            </header>
                            <div className={styles.sectionBody}>
                                <Suspense key={active.id} fallback={<Loading/>}><active.View/></Suspense>
                            </div>
                        </section>
                    </>
                ) : <div className={`${workbench.empty} ${styles.empty}`}><p>{tx('暂无配置项')}</p></div>}
            </main>
        </div>
    );
}
