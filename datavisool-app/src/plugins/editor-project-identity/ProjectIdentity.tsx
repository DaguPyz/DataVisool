/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {useState} from 'react';
import {observer} from 'mobx-react';
import type {EditorRegionProps} from '@datavisool/sdk/plugin/contracts/editorLayout';
import editorLogoMark from '@/shared/assets/datavisool-logo.webp';
import './ProjectIdentity.less';

const ProjectIdentity = observer(({project}: EditorRegionProps) => {
    const uiTranslate = useDataVisoolUITranslate();
    const title = project.editing?.readScene()?.name || uiTranslate('未命名项目');
    const [logoSrc, setLogoSrc] = useState('/static/logo/logo.png');
    return <div className="workspace-project-identity" title={title} data-viewport-ui="">
        <img src={logoSrc} onError={() => setLogoSrc(editorLogoMark)} alt={uiTranslate("品牌LOGO")}/>
        <span className="workspace-project-name">{title}</span>
    </div>;
});

export default ProjectIdentity;
