/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {Suspense, useEffect, useState} from 'react';
import type {DesignerProjectSession, DesignerSessionFactory} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import type {ScreenFitService} from '@datavisool/sdk/plugin/contracts/screenFit';
import './DesignerRelease.less';
import {observer} from "mobx-react";
import {Button, Input, Loading} from "@datavisool/ui";
import type {GlobalModalService} from '@datavisool/sdk/plugin/contracts/globalModal';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {LocalizedText} from '@datavisool/ui/basic';
import {getContext} from '@/visloom/index.ts';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';

function ReleasePasswordInput({onChange}: {onChange: (password: string) => void}) {
    const t = useDataVisoolUITranslate();
    return <Input placeholder={t('请修输入密码')} type="password" onChange={onChange}/>;
}

const DesignerRelease = observer(({id, createSession, globalModal, ScreenFit}: {
    id: string;
    createSession: DesignerSessionFactory;
    globalModal: GlobalModalService;
    ScreenFit: ScreenFitService['ScreenFit'];
}) => {
    const globalMessage = getContext().get(globalMessageKey);
    const [expired, setExpired] = useState(false);
    const [project, setProject] = useState<DesignerProjectSession>();

    useEffect(() => {
        const controller = new AbortController();
        const session = createSession();
        let password = '';
        let modalId: string | undefined;
        setExpired(false);
        setProject(session);

        const closeModal = () => {
            if (modalId) globalModal.destroy(modalId);
            modalId = undefined;
        };
        const load = async (confirmedPassword?: string) => {
            try {
                await session.load(id, confirmedPassword, () => {
                    if (!controller.signal.aborted) setExpired(true);
                });
                if (controller.signal.aborted || !session.loaded) return;
                password = '';
                if (confirmedPassword && session.name) document.title = session.name;
                closeModal();
            } catch (error) {
                if (!controller.signal.aborted) console.error('加载发布项目失败', error);
            }
        };

        const backendRequest = getContext().get(backendRequestKey);
        void backendRequest.get<{encrypt: boolean}>(`/api/release/getReleaseInfo/${id}`, {auth: 'anonymous', signal: controller.signal}).then(info => {
            if (controller.signal.aborted || !info) return;
            if (!info.encrypt) {
                void load();
                return;
            }
            modalId = globalModal.confirm({
                title: <LocalizedText source="密码校验"/>,
                closable: false,
                maskClosable: false,
                keyboard: false,
                content: <div style={{padding: '10px 0px'}}>
                    <ReleasePasswordInput onChange={value => { password = value; }}/>
                    {window.top !== window.self && <a href={location.href} target="_blank" rel="noopener noreferrer">在新窗口打开</a>}
                </div>,
                footer: [
                    <div style={{textAlign: 'right'}} key="confirm">
                        <Button type="primary" onClick={() => {
                            if (password) void load(password);
                            else globalMessage.warning(<LocalizedText source="请输入密码"/>);
                        }}><LocalizedText source="确认"/></Button>
                    </div>
                ],
            });
        }).catch(error => {
            if (!controller.signal.aborted) console.error('获取发布项目信息失败', error);
        });

        return () => {
            controller.abort();
            closeModal();
            session.close();
        };
    }, [createSession, globalModal, id]);

    if (expired) return <Button onClick={() => location.reload()}>发布已更新或授权已失效，点击重新加载</Button>;
    if (!project?.loaded) return <Loading/>;

    const {width, height, adaptationType, filterStyle, content} = project.renderCanvas();
    const canvasDom = <div className="datavisool-project-release" style={{width, height, ...filterStyle}}>
        {content}
    </div>;
    return (
        <Suspense fallback={<Loading/>}>
            {adaptationType && adaptationType === 'none' ? canvasDom :
                <ScreenFit width={width!} height={height!} mode={adaptationType}>
                    {canvasDom}
                </ScreenFit>}
        </Suspense>
    );
});

export default DesignerRelease;
