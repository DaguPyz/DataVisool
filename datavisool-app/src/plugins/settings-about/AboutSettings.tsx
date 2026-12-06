/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {IconMessage, IconChevronRight} from '@datavisool/icons';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import packageJson from '@/../package.json';
import {LocalizedText} from '@datavisool/ui/basic';
import {getContext} from '@/visloom/index.ts';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import logo from '@/shared/assets/datavisool-logo.webp';
import workbench from '@/shared/workbench/WorkbenchManagement.module.less';
import styles from './AboutSettings.module.less';

export default function AboutSettings() {
    const tx = useDataVisoolUITranslate();
    const globalMessage = getContext().get(globalMessageKey);

    function reportIssue() {
        try {
            window.open('https://github.com/DaguPyz/DataVisool/issues', '_blank', 'noopener,noreferrer');
        } catch (error) {
            console.error('open issue page failed', error);
            void globalMessage.error(<LocalizedText source="无法打开链接，请检查浏览器设置"/>);
        }
    }

    return (
        <div className={styles.aboutWrap}>
            <div className={styles.versionRow}>
                <span className={workbench.recordIcon} aria-hidden="true"><img src={logo} alt="" draggable={false}/></span>
                <strong>DataVisool Web</strong>
                <span className={workbench.badge}>{tx('版本')} {packageJson.version}</span>
            </div>
            <button className={styles.aboutRow} type="button" onClick={reportIssue}>
                <span className={workbench.recordIcon} aria-hidden="true"><IconMessage size={20}/></span>
                <span className={styles.aboutText}>
                    <span className={styles.aboutTitle}>{tx('报告问题')}</span>
                    <span className={styles.aboutDescription}>{tx('提交您遇到的问题，帮助我们改进')}</span>
                </span>
                <IconChevronRight className={styles.arrowIcon} size={16} aria-hidden="true"/>
            </button>
        </div>
    );
}
