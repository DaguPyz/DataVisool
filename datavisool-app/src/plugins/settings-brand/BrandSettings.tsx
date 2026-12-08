/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconInfo, IconLandscape, IconUpload} from '@datavisool/icons';
import {observer} from 'mobx-react';
import {useId} from 'react';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {BrandLogo} from '@datavisool/sdk/plugin/contracts/brand';
import defaultBrand from './assets/datavisool-brand.png';
import defaultLogo from '@/shared/assets/datavisool-logo.webp';
import workbench from '@/shared/workbench/WorkbenchManagement.module.less';
import styles from './BrandSettings.module.less';

const choices = [
    {logo: 'main', title: '品牌主图', size: '建议尺寸 320x120px', fallback: defaultBrand},
    {logo: 'icon', title: '品牌LOGO', size: '建议尺寸 80x80px', fallback: defaultLogo},
] as const;

interface BrandSettingsProps {
    images: Readonly<Record<BrandLogo, string>>;
    upload(logo: BrandLogo, file: File): Promise<void>;
}

const BrandSettings = observer(function BrandSettings({images, upload}: BrandSettingsProps) {
    const tx = useDataVisoolUITranslate();
    const licenseNoticeId = useId();

    function chooseImage(logo: BrandLogo) {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/png,image/jpeg,image/gif,image/bmp';
        input.onchange = () => {
            const file = input.files?.[0];
            if (file) void upload(logo, file);
        };
        input.click();
    }

    return (
        <div className={styles.brandBlock}>
            <div className={styles.brandHeader}>
                <span className={workbench.recordIcon} aria-hidden="true"><IconLandscape size={20}/></span>
                <div className={styles.generalMeta}>
                    <h2 className={styles.generalTitle}>{tx('品牌设置')}</h2>
                    <p className={styles.generalDesc}>{tx('支持 PNG、JPEG、GIF 或 BMP 图片。')}</p>
                </div>
            </div>
            <p id={licenseNoticeId} className={styles.brandLicenseNotice}>
                <IconInfo size={16} aria-hidden="true"/>
                <span>{tx('根据 DataVisool 许可证，企业或其他组织内部使用本软件时须保留 DataVisool 品牌标识。替换品牌主图或 LOGO 前，须取得许可方的书面授权。')}</span>
            </p>
            <div className={styles.brandGrid}>
                {choices.map(({logo, title, size, fallback}) => (
                    <button key={logo} type="button" onClick={() => chooseImage(logo)}
                            aria-describedby={licenseNoticeId}
                            className={`${workbench.record} ${styles.brandUploadCard}`} data-logo={logo}>
                        <span className={styles.generalMeta}>
                            <span className={styles.generalTitle}>{tx(title)}</span>
                            <span className={styles.generalDesc}>{tx(size)}</span>
                        </span>
                        <span className={styles.brandImageBox}>
                            <img src={images[logo]} alt={tx(title)} onError={({currentTarget}) => {
                                if (currentTarget.getAttribute('src') !== fallback) currentTarget.src = fallback;
                            }}/>
                        </span>
                        <span className={styles.brandUploadAction}><IconUpload size={15} aria-hidden="true"/>{tx('点击上传')}</span>
                    </button>
                ))}
            </div>
        </div>
    );
});

export default BrandSettings;
