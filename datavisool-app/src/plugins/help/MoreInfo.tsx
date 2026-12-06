/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {getContext} from '@/visloom/index.ts';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {IconBookOpen, IconHeadset, IconUsers, IconChevronRight, IconVideoCamera} from "@datavisool/icons";
import workbench from '@/shared/workbench/WorkbenchManagement.module.less';
import styles from "./MoreInfo.module.less";
import {type ReactNode, useState, useSyncExternalStore} from "react";
import author from "@/shared/assets/support-qr-code.webp";
import ContactAuthorModal from "@/shared/components/contact-author/ContactAuthorModal.tsx";
import type {I18nBinding} from "@datavisool/sdk/plugin/contracts/i18n";
import {LocalizedText} from "@datavisool/ui/basic";

export default function MoreInfo({i18n, subscribeLocale}: I18nBinding) {
    const globalMessage = getContext().get(globalMessageKey);
    useSyncExternalStore(subscribeLocale, i18n.getLocale);
    const translate = i18n.translate;
    const [wechatQrOpen, setWechatQrOpen] = useState<boolean>(false);
    const guideUrl = (import.meta.env.VITE_USER_GUIDE_URL || '/docs').trim();
    const guideIsExternal = /^https?:\/\//i.test(guideUrl);

    const openExternalLink = (url: string) => {
        try {
            window.open(url, '_blank', 'noopener,noreferrer');
        } catch (error) {
            console.error('Failed to open the external link', error);
            globalMessage.error(<LocalizedText source="无法打开链接，请检查浏览器设置"/>);
        }
    };

    const openWechatQr = () => setWechatQrOpen(true);

    const listConfig = [
        {
            content: translate('使用文档'),
            icon: <IconBookOpen size={20}/>,
            href: guideUrl,
            description: translate('查阅 DataVisool Web 操作指南'),
        },
        {
            content: translate('视频教程'),
            icon: <IconVideoCamera size={20}/>,
            onClick: () => openExternalLink('https://www.bilibili.com/video/BV1z1421m7v2/?share_source=copy_web&vd_source=ece0559aa5b8c4f5c0d7307cb2b06aac'),
            description: translate('观看详细的操作演示视频'),
        },
        {
            content: translate('联系支持'),
            icon: <IconHeadset size={20}/>,
            onClick: openWechatQr,
            description: translate('获取专业的技术支持服务'),
        },
        {
            content: translate('社区交流'),
            icon: <IconUsers size={20}/>,
            onClick: openWechatQr,
            description: translate('加入社区与其他用户交流'),
        }
    ]

    return (
        <div className={`${workbench.page} ${styles.moreInfoContainer}`}>
            <ContactAuthorModal open={wechatQrOpen} onClose={() => setWechatQrOpen(false)} qrImgSrc={author}/>
            <header className={workbench.header}>
                <div className={workbench.title}>
                    <h1>{translate('帮助信息')}</h1>
                    <p>{translate('获取更多关于')} DataVisool Web {translate('的信息和支持')}</p>
                </div>
            </header>

            <main className={styles.cardGrid}>
                {listConfig.map((item, index) => (
                    <HelpCard key={index} item={item} href={item.href} external={!!item.href && guideIsExternal}
                              onClick={item.onClick}/>
                ))}
            </main>
        </div>
    );
}

function HelpCard({item, href, external, onClick}: {
    item: {content: string; icon: ReactNode; description: string};
    href?: string;
    external: boolean;
    onClick?: () => void;
}) {
    const className = `${workbench.record} ${styles.infoCard}`;
    const content = <>
        <span className={workbench.recordIcon} aria-hidden="true">{item.icon}</span>
        <div>
            <h2 className={styles.cardTitle}>{item.content}</h2>
            <p className={styles.cardDescription}>{item.description}</p>
        </div>
        <IconChevronRight size={16} aria-hidden="true" className={styles.arrowIcon}/>
    </>;

    if (href) return <a className={className} href={href} target={external ? '_blank' : undefined}
                       rel={external ? 'noopener noreferrer' : undefined}>{content}</a>;
    return <button type="button" className={className} onClick={onClick}>{content}</button>;
}
