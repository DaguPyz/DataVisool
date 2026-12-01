/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {useEffect, useRef, useState} from "react";
import {Button, Dialog} from "@datavisool/ui";
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import packageJson from "@/../package.json";
import ContactAuthorModal from "@/comps/common-component/contact-author/ContactAuthorModal.tsx";
import defaultSupportQrCode from "@/shared/assets/support-qr-code.webp";
import type {BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {BeginScopedRequest, ScopedRequest} from "@/util/useScopedRequests.ts";
import styles from "./WebUpdateNotice.module.less";

interface WebUpdateCheckResult {
    needUpgrade: boolean;
    latestVersion?: string;
    supportQrCodeUrl?: string;
    available?: boolean;
}

const CURRENT_VERSION = packageJson.version;

interface WebUpdateNoticeProps {
    readonly backendRequest: BackendRequestService;
    readonly beginRequest: BeginScopedRequest;
}

export default function WebUpdateNotice({backendRequest, beginRequest}: WebUpdateNoticeProps) {
    const t = useDataVisoolUITranslate();
    const [update, setUpdate] = useState<WebUpdateCheckResult | null>(null);
    const [contactOpen, setContactOpen] = useState(false);
    const [skipping, setSkipping] = useState(false);
    const skipRequest = useRef<ScopedRequest>();
    const latestVersion = update?.latestVersion?.trim() || "—";

    useEffect(() => {
        setUpdate(null);
        setContactOpen(false);
        setSkipping(false);
        const request = beginRequest();
        if (!request) return;

        const query = new URLSearchParams({currentVersion: CURRENT_VERSION});
        void backendRequest.get<WebUpdateCheckResult>(`/api/webUpdate/check?${query}`, {
            signal: request.signal, suppressErrorMessage: true,
        }).then(result => {
            if (!request.signal.aborted && result?.needUpgrade === true && result.latestVersion && result.available !== false) {
                setUpdate(result);
            }
        }).catch(() => { /* Automatic checks are silent when the update service is unavailable. */ }).finally(request.finish);

        return () => {
            request.abort();
            const skippingRequest = skipRequest.current;
            skipRequest.current = undefined;
            skippingRequest?.abort();
        };
    }, [backendRequest, beginRequest]);

    const skipVersion = async () => {
        if (!update?.latestVersion || skipRequest.current) return;
        const request = beginRequest();
        if (!request) return;
        skipRequest.current = request;
        setSkipping(true);
        try {
            const saved = await backendRequest.post<boolean>("/api/webUpdate/skip", {
                latestVersion: update.latestVersion,
            }, {signal: request.signal});
            if (!request.signal.aborted && saved) {
                setUpdate(null);
            }
        } finally {
            request.finish();
            if (skipRequest.current === request) {
                skipRequest.current = undefined;
                setSkipping(false);
            }
        }
    };

    return (
        <>
            <Dialog
                open={Boolean(update)}
                title={null}
                hideHeader={true}
                width={440}
                centered={true}
                mask={true}
                maskClosable={false}
                showClose={false}
                zIndex={2000}
                className={styles.dialog}
            >
                <section className={styles.notice}>
                    <div className={styles.heading}>
                        <div className={styles.updateMark} aria-hidden={true}>↑</div>
                        <div className={styles.headingText}>
                            <span>{t('版本更新')}</span>
                            <h2>{t('发现新版本')}</h2>
                        </div>
                        <span className={styles.releaseBadge}>{t('新版本')}</span>
                    </div>
                    <p className={styles.message}>{t('DataVisool 已经发布最新版本，请联系售后人员进行升级。')}</p>
                    <div className={styles.versionInfo}>
                        <div>
                            <span>{t('当前版本')}</span>
                            <strong>{CURRENT_VERSION}</strong>
                        </div>
                        <i aria-hidden={true}>→</i>
                        <div className={styles.latestVersion}>
                            <span>{t('最新版本')}</span>
                            <strong>{latestVersion}</strong>
                        </div>
                    </div>
                    <div className={styles.actions}>
                        <Button className={styles.skipButton} type="text" loading={skipping} onClick={() => void skipVersion()}>{t('跳过该版本')}</Button>
                        <Button className={styles.contactButton} type="primary" onClick={() => setContactOpen(true)}>{t('联系售后人员')}</Button>
                    </div>
                </section>
            </Dialog>
            <ContactAuthorModal
                open={contactOpen}
                onClose={() => setContactOpen(false)}
                qrImgSrc={update?.supportQrCodeUrl || defaultSupportQrCode}
                title={t('联系售后人员')}
                hint={t('微信扫码联系售后进行升级')}
                zIndex={2100}
            />
        </>
    );
}
