/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {Suspense, useEffect, useState, useSyncExternalStore} from 'react';
import {Card, Loading, Menu} from '@datavisool/ui';
import type {SettingsSection} from '@datavisool/sdk/plugin/contracts/settings';
import type {I18nBinding} from '@datavisool/sdk/plugin/contracts/i18n';
import settingsGearArt from './assets/settings-gear-art.webp';
import settingsHexBadge from './assets/settings-hex-badge.webp';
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
        <div className={styles.page}>
            <div className={styles.hero}>
                <img className={styles.heroBadge} src={settingsHexBadge} alt="" draggable={false}/>
                <div className={styles.heroText}>
                    <div className={styles.heroTitle}>{tx('设置')}</div>
                    <div className={styles.heroSubtitle}>{tx('个性化你的本地体验与偏好配置')}</div>
                </div>
            </div>
            {active ? (
                <div className={styles.main}>
                    <Card className={styles.navCard} bordered={false}>
                        <Menu mode="inline" selectedKeys={[active.id]} onClick={({key}) => setSelectedId(key)}
                              items={sections.map(({id, icon, title}) => ({key: id, icon, label: tx(title)}))}/>
                        <div className={styles.navArtwork} aria-hidden="true">
                            <img src={settingsGearArt} alt="" draggable={false}/>
                        </div>
                    </Card>
                    <Card className={styles.contentCard} bordered={false}>
                        <div className={styles.sectionHead}>
                            <div className={styles.sectionTitle}>{tx(active.title)}</div>
                            {active.subtitle && <div className={styles.sectionSubtitle}>{tx(active.subtitle)}</div>}
                        </div>
                        <div className={styles.sectionBody}>
                            <Suspense key={active.id} fallback={<Loading/>}><active.View/></Suspense>
                        </div>
                    </Card>
                </div>
            ) : <Card className={styles.contentCard} bordered={false}>{tx('暂无配置项')}</Card>}
        </div>
    );
}
