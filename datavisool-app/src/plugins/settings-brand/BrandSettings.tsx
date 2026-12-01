/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconSettings} from '@datavisool/icons';
import {observer} from 'mobx-react';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {BrandLogo} from '@datavisool/sdk/plugin/contracts/brand';
import defaultBrand from './assets/datavisool-brand.png';
import defaultLogo from '@/shared/assets/datavisool-logo.webp';
import styles from './BrandSettings.module.less';

const choices = [
    {logo: 'main', title: '品牌主图', size: '建议尺寸 320x120px', fallback: defaultBrand},
    {logo: 'icon', title: '品牌LOGO', size: '建议尺寸 80x80px', fallback: defaultLogo},
] as const;

interface BrandSettingsProps {
    images: Readonly<Record<BrandLogo, string>>;
    upload(logo: BrandLogo, file: File): Promise<void>;
}

export default observer(function BrandSettings({images, upload}: BrandSettingsProps) {
    const tx = useDataVisoolUITranslate();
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
        <div className={styles.generalWrap}>
            <div className={`${styles.generalBlock} ${styles.brandBlock}`}>
                <div className={styles.brandHeader}>
                    <div className={styles.generalIcon} aria-hidden="true"><IconSettings size={34}/></div>
                    <div className={styles.generalMeta}>
                        <div className={styles.generalTitle}>{tx('品牌设置')}</div>
                        <div className={styles.generalDesc}>{tx('支持 PNG、JPEG、GIF 或 BMP 图片。')}</div>
                    </div>
                </div>
                <div className={styles.brandGrid}>
                    {choices.map(({logo, title, size, fallback}) => (
                        <button key={logo} type="button" onClick={() => chooseImage(logo)}
                                className={logo === 'icon' ? `${styles.brandUploadCard} ${styles.logoCard}` : styles.brandUploadCard}>
                            <span className={styles.brandUploadTitle}>{tx(title)}</span>
                            <span className={styles.brandUploadDesc}>{tx(size)}</span>
                            <span className={styles.brandImageBox}>
                                <img src={images[logo]} alt={tx(title)} onError={({currentTarget}) => {
                                    if (currentTarget.getAttribute('src') !== fallback) currentTarget.src = fallback;
                                }}/>
                            </span>
                            <span className={styles.brandUploadAction}>{tx('点击上传')}</span>
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
});
