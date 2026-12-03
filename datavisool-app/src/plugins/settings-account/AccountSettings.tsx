/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useEffect, useState, type KeyboardEvent} from 'react';
import {runInAction} from 'mobx';
import {observer} from 'mobx-react';
import {Avatar, Button, Input, Tag} from '@datavisool/ui';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {IconCheck, IconX, IconPencil, IconPhone, IconMail, IconShield, IconUser} from '@datavisool/icons';
import type {IUserInfo, SessionService} from '@datavisool/sdk/plugin/contracts/session';
import {LocalizedText} from '@datavisool/ui/basic';
import {getContext} from '@/visloom/index.ts';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import type {WorkbenchRequests} from '@/shared/workbench/pageServices.ts';
import {HybridCryptoUtil} from '@/util/HybridCryptoUtil.ts';
import accountWaveBg from './assets/account-wave-bg.webp';
import styles from './AccountSettings.module.less';

type AccountFieldKey = 'name' | 'phone' | 'email' | 'password';

export interface AccountSettingsState {
    profile: IUserInfo | null;
    savingField: AccountFieldKey | null;
}

interface AccountSettingsProps {
    state: AccountSettingsState;
    session: SessionService;
    requests: WorkbenchRequests;
}

export default observer(function AccountSettings({state, session, requests}: AccountSettingsProps) {
    const tx = useDataVisoolUITranslate();
    const globalMessage = getContext().get(globalMessageKey);
    const sessionUser = session.getUserInfo();
    const userInfo = state.profile && state.profile.token === sessionUser?.token ? state.profile : sessionUser;

    useEffect(() => {
        const account = session.getUserInfo();
        if (!account?.id || !requests.canOperate()) return;
        const controller = new AbortController();
        const profileAtStart = state.profile;
        void requests.get<Partial<IUserInfo>>(`/api/user/getUser/${account.id}`, {signal: controller.signal}).then(result => {
            if (!result || controller.signal.aborted || session.getUserInfo()?.token !== account.token || state.profile !== profileAtStart) return;
            const {name = account.name, username = account.username, avatar = account.avatar,
                phone = account.phone, email = account.email} = result;
            runInAction(() => { state.profile = {...account, name, username, avatar, phone, email}; });
        }).catch(error => {
            if (controller.signal.aborted) return;
            console.error('load account user info failed', error);
            void globalMessage.error(<LocalizedText source="获取用户信息失败"/>);
        });
        return () => controller.abort();
    }, [session, requests, state, globalMessage, sessionUser?.token]);

    async function saveField(account: IUserInfo, fieldKey: AccountFieldKey, value: string) {
        try {
            const encoded = await HybridCryptoUtil.encryptRequest(JSON.stringify({id: account.id, [fieldKey]: value}), requests);
            if (!requests.canOperate() || session.getUserInfo()?.token !== account.token) return false;
            const saved = await requests.post<boolean>('/api/user/update', encoded);
            const current = session.getUserInfo();
            if (!current || current.token !== account.token) return false;
            if (saved !== true) {
                if (saved !== null) void globalMessage.error(<LocalizedText source="保存失败"/>);
                return false;
            }
            const updated = {
                ...current,
                name: account.name ?? current.name,
                username: account.username || current.username,
                avatar: account.avatar ?? current.avatar,
                phone: account.phone,
                email: account.email,
            };
            if (fieldKey !== 'password') updated[fieldKey] = value;
            session.setUserInfo(updated);
            runInAction(() => { state.profile = updated; });
            void globalMessage.success(<LocalizedText source="修改成功"/>);
            return true;
        } catch (error) {
            console.error('update account user info failed', error);
            void globalMessage.error(<LocalizedText source="保存失败"/>);
            return false;
        } finally {
            runInAction(() => { state.savingField = null; });
        }
    }

    async function updateAccountField(fieldKey: AccountFieldKey, value: string) {
        if (!userInfo || state.savingField || !requests.canOperate()) return false;
        const nextValue = fieldKey === 'password' ? value : value.trim();
        if (fieldKey === 'name' && !nextValue) {
            globalMessage.warning(<LocalizedText source='请输入显示名称'/>);
            return false;
        }
        if (fieldKey === 'password' && !nextValue.trim()) {
            globalMessage.warning(<LocalizedText source='请输入密码'/>);
            return false;
        }
        if (fieldKey === 'password' && (Array.from(nextValue).length < 8 || new TextEncoder().encode(nextValue).length > 72)) {
            globalMessage.warning(<LocalizedText source='密码至少8个字符且不超过72字节'/>);
            return false;
        }
        if (fieldKey === 'email' && nextValue && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextValue)) {
            globalMessage.warning(<LocalizedText source='请输入正确的邮箱地址'/>);
            return false;
        }

        runInAction(() => { state.savingField = fieldKey; });
        return requests.trackWrite(saveField(userInfo, fieldKey, nextValue));
    }

    const displayName = userInfo?.name || userInfo?.username || '-';
    const userId = userInfo?.id || '-';
    const accountRows: Array<{
        key: AccountFieldKey;
        label: string;
        value: string;
        placeholder: string;
        icon: JSX.Element;
        type?: string;
    }> = [
        {
            key: 'name',
            label: tx('显示名称'),
            value: userInfo?.name || '',
            placeholder: tx('请输入显示名称'),
            icon: <IconUser size={22}/>
        },
        {
            key: 'phone',
            label: tx('电话'),
            value: userInfo?.phone || '',
            placeholder: tx('请输入电话号码'),
            icon: <IconPhone size={22}/>
        },
        {
            key: 'email',
            label: tx('邮箱'),
            value: userInfo?.email || '',
            placeholder: tx('请输入邮箱地址'),
            icon: <IconMail size={22}/>
        }
    ];

    return (
        <div className={styles.accountWrap}>
            <div className={styles.accountCard}>
                <div
                    className={styles.accountTop}
                    style={{backgroundImage: `url(${accountWaveBg})`}}
                >
                    <div className={styles.accountLeft}>
                        <Avatar
                            size={72}
                            className={styles.accountAvatar}
                            src={userInfo?.avatar}
                            alt={tx('头像')}
                        >
                            {(displayName || 'U').slice(0, 1).toUpperCase()}
                        </Avatar>
                        <div className={styles.accountMeta}>
                            <div className={styles.accountNameRow}>
                                <span className={styles.accountName}>{displayName}</span>
                                <Tag className={styles.accountIdTag} bordered={false}>ID {userId}</Tag>
                            </div>
                            <div className={styles.accountSub}>
                                <span className={styles.accountStatusDot} aria-hidden={true}/>
                                <span className={styles.accountStatusText}>{tx('已登录')}</span>
                                <span>{tx('用户名')}：<span>{userInfo?.username || '-'}</span></span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className={styles.accountSections}>
                    <section className={styles.accountSection}>
                        <div className={styles.accountSectionTitle}>{tx('基本信息')}</div>
                        <div className={styles.accountFieldGrid}>
                            {accountRows.map((row) => (
                                <AccountEditableField
                                    key={row.key}
                                    tx={tx}
                                    label={row.label}
                                    value={row.value}
                                    placeholder={row.placeholder}
                                    type={row.type}
                                    icon={row.icon}
                                    loading={state.savingField === row.key}
                                    onSave={(value) => updateAccountField(row.key, value)}
                                />
                            ))}
                        </div>
                    </section>
                    <section className={styles.accountSection}>
                        <div className={styles.accountSectionTitle}>{tx('安全设置')}</div>
                        <div className={styles.accountFieldGrid}>
                            <AccountEditableField
                                tx={tx}
                                label={tx('密码')}
                                value="******"
                                displayValue="******"
                                editValue=""
                                placeholder={tx('请输入新密码')}
                                type="password"
                                icon={<IconShield size={22}/>}
                                wide
                                loading={state.savingField === 'password'}
                                onSave={(value) => updateAccountField('password', value)}
                            />
                        </div>
                    </section>
                </div>
            </div>
        </div>
    );
});

interface AccountEditableFieldProps {
    tx: (source: string) => string;
    label: string;
    value: string;
    displayValue?: string;
    editValue?: string;
    placeholder?: string;
    type?: string;
    icon: JSX.Element;
    wide?: boolean;
    loading?: boolean;
    onSave: (value: string) => Promise<boolean>;
}

function AccountEditableField(props: AccountEditableFieldProps) {
    const {tx, label, value, displayValue, editValue, placeholder, type, icon, wide, loading, onSave} = props;
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(editValue ?? value);
    const shownValue = displayValue ?? value;

    const beginEdit = () => {
        setDraft(editValue ?? value);
        setEditing(true);
    };

    const cancelEdit = () => {
        setDraft(editValue ?? value);
        setEditing(false);
    };

    const save = async () => {
        if (loading) return;
        const saved = await onSave(draft);
        if (saved) {
            setEditing(false);
        }
    };

    const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Escape' && !loading) {
            cancelEdit();
        }
    };

    return (
        <div className={`${styles.accountFieldCard} ${wide ? styles.accountFieldCardWide : ''}`}
             data-editing={editing ? 'true' : undefined}>
            <div className={styles.accountFieldHeader}>
                <span className={styles.accountFieldIcon} aria-hidden={true}>{icon}</span>
                <span className={styles.accountFieldLabel}>{label}</span>
                {!editing ? (
                    <button
                        className={styles.accountFieldEditButton}
                        type="button"
                        onClick={beginEdit}
                        aria-label={`${tx('编辑')}${label}`}
                    >
                        <IconPencil size={18}/>
                    </button>
                ) : null}
            </div>
            {!editing ? (
                <div className={`${styles.accountFieldValue} ${shownValue ? '' : styles.accountFieldPlaceholder}`}>
                    {shownValue || '-'}
                </div>
            ) : (
                <div className={styles.accountFieldEditor}>
                    <Input
                        value={draft}
                        onChange={setDraft}
                        placeholder={placeholder}
                        type={type}
                        autoFocus
                        onPressEnter={() => void save()}
                        onKeyDown={onKeyDown}
                        controlClassName={styles.accountFieldInput}
                    />
                    <div className={styles.accountFieldActions}>
                        <Button
                            type="primary"
                            className={styles.accountSaveButton}
                            loading={loading}
                            icon={<IconCheck size={14}/>}
                            onClick={() => void save()}
                        >
                            {tx('保存')}
                        </Button>
                        <Button
                            type="default"
                            className={styles.accountCancelButton}
                            disabled={loading}
                            icon={<IconX size={14}/>}
                            onClick={cancelEdit}
                        >
                            {tx('取消')}
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}
