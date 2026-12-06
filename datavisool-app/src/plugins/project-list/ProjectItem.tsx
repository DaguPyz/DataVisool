/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {getContext} from '@/visloom/index.ts';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {LocalizedText} from "@datavisool/ui/basic";
import "./ProjectItem.less";
import {IconCopyDocument, IconEditDocument, IconEllipsis, IconEye, IconFolder, IconPencil, IconSettings, IconTrash} from "@datavisool/icons";
import {type MouseEvent, useEffect, useRef, useState} from "react";
import type {RouterService} from "@datavisool/sdk/plugin/contracts/router";
import {Button, Dropdown, type DropdownMenuItem} from "@datavisool/ui";

const PROJECT_NAME_MAX_LENGTH = 50;

export interface ProjectItemProps {
    id: string;
    name: string;
    cover?: string;
    description?: string;
    updatedAt?: string;
    doOperate: (id: string, type: string) => void;
    canOperate: () => boolean;
    navigate: RouterService['navigate'];
    renameProject: (id: string, name: string) => Promise<boolean>;
    translate: (source: string) => string;
}

export default function ProjectItem(props: ProjectItemProps) {
    const globalMessage = getContext().get(globalMessageKey);
    const {cover, description, id, updatedAt, doOperate, canOperate, navigate, renameProject, translate: tx} = props;
    const [displayName, setDisplayName] = useState(props.name);
    const [renameValue, setRenameValue] = useState<string | null>(null);
    const [savingName, setSavingName] = useState(false);
    const [failedCover, setFailedCover] = useState<string>();
    const mounted = useRef(false);
    const coverUrl = cover?.trim();
    const visibleCover = coverUrl !== failedCover ? coverUrl : undefined;
    const hasDescription = Boolean(description?.trim());
    const editLabel = tx("编辑");
    const previewLabel = tx("预览");

    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);

    useEffect(() => {
        setDisplayName(props.name);
    }, [props.name]);

    const items: DropdownMenuItem[] = [
        {
            key: 'rename',
            label: tx('重命名'),
            icon: <IconPencil/>,
            disabled: savingName,
            onClick: () => { if (canOperate()) setRenameValue(displayName); }
        },
        {
            key: 'clone',
            label: tx('复制'),
            icon: <IconCopyDocument/>,
            onClick: () => doOperate(id, "clone")
        },
        {
            key: 'settings',
            label: tx('设置'),
            icon: <IconSettings/>,
            onClick: () => void navigate(`/home/projectSetting/${encodeURIComponent(id)}`, {state: {title: displayName}})
        },
        {type: 'divider'},
        {
            key: 'delete',
            label: tx('删除'),
            icon: <IconTrash/>,
            danger: true,
            onClick: () => doOperate(id, "del")
        }
    ];

    const updateName = async () => {
        if (renameValue === null || !canOperate()) return;
        setRenameValue(null);
        if (!renameValue.trim()) {
            globalMessage.error(<LocalizedText source="请输入项目名称"/>);
            return;
        }
        if (renameValue === displayName) return;

        setSavingName(true);
        const saved = await renameProject(id, renameValue).catch(() => false);
        if (!mounted.current) return;
        setSavingName(false);
        if (saved) {
            setDisplayName(renameValue);
            globalMessage.success(<LocalizedText source="保存成功"/>);
        } else {
            globalMessage.error(<LocalizedText source="保存失败"/>);
        }
    }

    const handleDoubleClick = (event: MouseEvent<HTMLElement>) => {
        if (renameValue !== null) {
            return;
        }

        const target = event.target;
        if (target instanceof Element && target.closest("button, input, textarea, select, [role='button']")) {
            return;
        }

        doOperate(id, "edit");
    }

    return (
        <article className="project-list-item" data-has-cover={visibleCover ? true : undefined}
                 aria-label={displayName} onDoubleClick={handleDoubleClick}>
            <div className="project-item-content">
                {visibleCover ? (
                    <div className="project-item-cover" aria-hidden="true">
                        <img src={visibleCover} alt="" onError={() => setFailedCover(visibleCover)}/>
                    </div>
                ) : (
                    <span className="project-item-placeholder" aria-hidden="true"><IconFolder size={18}/></span>
                )}
                <div className="project-item-main">
                    {renameValue !== null ? (
                        <div className="project-rename-input">
                            <input
                                aria-label={tx("项目名称")}
                                autoFocus
                                value={renameValue}
                                maxLength={PROJECT_NAME_MAX_LENGTH}
                                onFocus={event => event.currentTarget.select()}
                                onBlur={updateName}
                                onKeyDown={(event) => {
                                    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                                        event.preventDefault();
                                        void updateName();
                                    }
                                }}
                                onChange={event => setRenameValue(event.currentTarget.value)}
                            />
                            <Button type="text" size="sm" className="project-item-rename-save"
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={() => void updateName()}>{tx("保存")}</Button>
                        </div>
                    ) : (
                        <h2 className="project-name-content" title={displayName}>{displayName}</h2>
                    )}
                    <p className="project-update-time">
                        {updatedAt ? <><span className="project-update-label">{tx("编辑于")} </span>{updatedAt}</> : tx("暂无时间")}
                    </p>
                    {hasDescription && (
                        <p className="project-description" title={description}>{description}</p>
                    )}
                </div>
            </div>
            <div className="project-item-actions">
                <Button type="text" size="sm" icon={<IconEditDocument/>}
                        className="project-item-action project-item-edit"
                        aria-label={editLabel} title={editLabel} onClick={() => doOperate(id, "edit")}>
                    <span className="project-item-action-label">{editLabel}</span>
                </Button>
                <Button type="text" size="sm" icon={<IconEye/>}
                        className="project-item-action"
                        aria-label={previewLabel} title={previewLabel} onClick={() => doOperate(id, "show")}>
                    <span className="project-item-action-label">{previewLabel}</span>
                </Button>
                <Dropdown menu={{items}} trigger={["click"]} placement="bottomRight"
                          className="project-item-more" popupClassName="project-item-menu">
                    <Button type="text" size="icon" className="project-item-action"
                            aria-label={tx("更多操作")} title={tx("更多操作")}><IconEllipsis/></Button>
                </Dropdown>
            </div>
        </article>
    )
}
