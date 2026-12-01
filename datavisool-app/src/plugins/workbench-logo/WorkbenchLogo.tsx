/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useState} from 'react';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {BrandLogo} from '@datavisool/sdk/plugin/contracts/brand';
import defaultLogo from '@/shared/assets/datavisool-logo.webp';
import defaultMainLogo from './assets/default-main-logo.png';
import './WorkbenchLogo.less';

export type LogoRevisions = Readonly<Partial<Record<BrandLogo, number>>>;

interface WorkbenchLogoProps {
    readonly compact: boolean;
    readonly logoRevisions: LogoRevisions;
}

export default function WorkbenchLogo({compact, logoRevisions}: WorkbenchLogoProps) {
    const tx = useDataVisoolUITranslate();
    const [failedMainLogo, setFailedMainLogo] = useState<string>();
    const [failedIconLogo, setFailedIconLogo] = useState<string>();
    const mainLogo = '/static/logo/main-logo.png' + (logoRevisions.main ? `?${logoRevisions.main}` : '');
    const iconLogo = '/static/logo/logo.png' + (logoRevisions.icon ? `?${logoRevisions.icon}` : '');
    return compact ? (
        <img
            key="icon"
            className="sidebar-brand-icon"
            src={failedIconLogo === iconLogo ? defaultLogo : iconLogo}
            onError={() => setFailedIconLogo(iconLogo)}
            alt={tx('品牌LOGO')}
            draggable={false}
        />
    ) : (
        <img
            key="main"
            className="sidebar-brand-main"
            src={failedMainLogo === mainLogo ? defaultMainLogo : mainLogo}
            onError={() => setFailedMainLogo(mainLogo)}
            alt={tx('品牌主图')}
            draggable={false}
        />
    );
}
