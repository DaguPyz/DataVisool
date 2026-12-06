/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {Select} from '@datavisool/ui';
import {IconEarth} from '@datavisool/icons';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {I18nService} from '@datavisool/sdk/plugin/contracts/i18n';
import {LocalizedText} from '@datavisool/ui/basic';
import {getContext} from '@/visloom/index.ts';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import workbench from '@/shared/workbench/WorkbenchManagement.module.less';
import styles from './GeneralSettings.module.less';

export default function GeneralSettings({i18n}: {i18n: I18nService}) {
    const tx = useDataVisoolUITranslate();
    const locale = i18n.getLocale();
    const globalMessage = getContext().get(globalMessageKey);
    const languageOptions = i18n.availableLocales.map(value => ({
        label: value === 'zh-CN' ? tx('简体中文') : 'English',
        value,
    }));

    function handleLocaleChange(value: string | number | Array<string | number>) {
        const nextLocale = i18n.availableLocales.find(option => option === value);
        if (nextLocale && nextLocale !== locale && i18n.setLocale(nextLocale) === nextLocale) {
            void globalMessage.success(<LocalizedText source="语言设置已更新"/>);
        }
    }

    return (
        <div className={styles.languageRow}>
            <span className={workbench.recordIcon} aria-hidden="true"><IconEarth size={20}/></span>
            <div className={styles.generalMeta}>
                <label className={styles.generalTitle} htmlFor="settings-language">{tx('界面语言')}</label>
                <p className={styles.generalDesc}>{tx('切换应用界面的显示语言。')}</p>
            </div>
            <Select
                id="settings-language"
                value={locale}
                options={languageOptions}
                className={styles.languageControl}
                controlClassName={workbench.searchControl}
                block
                onChange={handleLocaleChange}
            />
        </div>
    );
}
