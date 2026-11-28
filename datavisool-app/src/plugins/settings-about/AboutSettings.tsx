/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {IconMessage, IconChevronRight} from '@datavisool/icons';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import packageJson from '@/../package.json';
import {LocalizedText} from '@/i18n/LocalizedText.tsx';
import {useGlobalMessage} from '@/shared/feedback/GlobalMessageContext.ts';
import {openExternalUrl} from '@/util/TauriCompatUtil.ts';
import aboutVersionBanner from './assets/about-version-banner.webp';
import styles from './AboutSettings.module.less';

export default function AboutSettings() {
    const tx = useDataVisoolUITranslate();
    const globalMessage = useGlobalMessage();

    function reportIssue() {
        void openExternalUrl('https://github.com/DaguPyz/DataVisool/issues').catch(error => {
            console.error('open issue page failed', error);
            void globalMessage.error(<LocalizedText source="无法打开链接，请检查应用权限或系统浏览器设置"/>);
        });
    }

    return (
        <div className={styles.aboutWrap}>
            <div className={styles.aboutTopCard}>
                <img className={styles.aboutVersionBanner} src={aboutVersionBanner} alt="" draggable={false}/>
                <div className={styles.aboutTopRow}>
                    <span className={styles.aboutTopVersion}>{tx('版本')}：{packageJson.version}</span>
                </div>
            </div>
            <div className={styles.aboutListCard}>
                <button className={styles.aboutRow} type="button" onClick={reportIssue}>
                    <span className={styles.aboutRowMain}>
                        <span className={styles.aboutRowIconWrap} aria-hidden="true"><IconMessage size={20}/></span>
                        <span className={styles.aboutRowText}>
                            <span className={styles.aboutRowLabel}>{tx('报告问题')}</span>
                            <span className={styles.aboutRowDesc}>{tx('提交您遇到的问题，帮助我们改进')}</span>
                        </span>
                    </span>
                    <span className={styles.aboutRowIcon} aria-hidden="true"><IconChevronRight size={12}/></span>
                </button>
            </div>
        </div>
    );
}
