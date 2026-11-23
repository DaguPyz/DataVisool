/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {FormEvent, useRef} from 'react';
import './ProjectHdItemImpl.less';
import type {ProjectManager} from "./ProjectManager.ts";
import {Button, Grid, Input, Radio} from "@datavisool/ui";
import {IProjectInfoManager, ProjectState} from "@datavisool/sdk/types";
import {Dialog} from "@datavisool/ui";


const ProjectHdItemImpl = ({onClose, projectManager, canEdit}: {onClose(): void; projectManager: ProjectManager; canEdit(): boolean}) => {
    const uiTranslate = useDataVisoolUITranslate();
    const configRef = useRef<IProjectInfoManager | null>({...projectManager.projectConfig});
    const {name, des, state} = configRef.current!;

    const doSave = (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!canEdit()) return;
        const {updateProjectConfig} = projectManager;
        updateProjectConfig(configRef.current!);
        onClose();
    }

    return (
        <Dialog title={uiTranslate("项目设置")} className={'datavisool-header-project-set'} open={true}
                onClose={onClose} mask centered showClose>
            <form onSubmit={doSave}>
                <div style={{display: 'flex', flexWrap: 'wrap'}}>
                    <Grid gridGap={'15px'} columns={2}>
                        <Input label={uiTranslate("项目名称")} defaultValue={name}
                               onChange={(name) => configRef.current!.name = name}/>
                        <Input label={uiTranslate("项目描述")} defaultValue={des}
                               onChange={(des) => configRef.current!.des = des}/>
                        <Radio label={uiTranslate("项目状态")} onChange={value => configRef.current!.state = value as ProjectState}
                               containerStyle={{gridColumn: '1/3'}}
                               defaultValue={state}
                               options={[
                                   {label: uiTranslate("草稿"), value: ProjectState.DRAFT},
                                   {label: uiTranslate("发布"), value: ProjectState.PUBLISH},
                                   {label: uiTranslate("封存"), value: ProjectState.SEALED}
                               ]}/>
                    </Grid>

                </div>
                <div className={'datavisool-header-project-footer'}>
                    <Button>{uiTranslate("保存")}</Button>
                    <Button onClick={onClose}>{uiTranslate("取消")}</Button>
                </div>
            </form>
        </Dialog>
    );
}

export default ProjectHdItemImpl;
