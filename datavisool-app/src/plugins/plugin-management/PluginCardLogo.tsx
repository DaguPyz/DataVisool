/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {useState} from 'react';
import * as icons from '@datavisool/icons';
import type {PluginLogo} from '@datavisool/sdk/plugin';
import styles from './PluginManagement.module.less';

export function PluginCardLogo({logo}: {logo: PluginLogo}) {
    const [failedSrc, setFailedSrc] = useState<string>();
    if (logo.type === 'icon') {
        const Icon = icons[logo.name as keyof typeof icons];
        return typeof Icon === 'function' ? <Icon size={22} className={styles.cardLogo} aria-hidden="true"/> : null;
    }
    return failedSrc === logo.src ? null : <img key={logo.src} className={styles.cardLogo} src={logo.src} alt="" loading="lazy"
        decoding="async" onError={() => setFailedSrc(logo.src)}/>;
}
