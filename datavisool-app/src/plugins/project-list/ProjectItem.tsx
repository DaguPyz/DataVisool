/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {getContext} from '@/visloom/index.ts';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {LocalizedText} from "@datavisool/ui/basic";
import "./ProjectItem.less";
import {IconCopyDocument, IconServer, IconTrash, IconPencil, IconEditDocument, IconTextFile, IconMap, IconEllipsisCircle, IconEye, IconSettings} from "@datavisool/icons";
import {type MouseEvent, useEffect, useRef, useState} from "react";
import type {RouterService} from "@datavisool/sdk/plugin/contracts/router";
import {Dropdown, DropdownMenuItem} from "@datavisool/ui";

const PROJECT_NAME_MAX_LENGTH = 50;

export interface ProjectItemProps {
    id: string;
    name: string;
    cover?: string;
    description?: string;
    updatedAt?: string;
    variant?: "analytics" | "mimo" | "map";
    doOperate: (id: string, type: string) => void;
    canOperate: () => boolean;
    navigate: RouterService['navigate'];
    renameProject: (id: string, name: string) => Promise<boolean>;
    translate: (source: string) => string;
}

export default function ProjectItem(props: ProjectItemProps) {
    const globalMessage = getContext().get(globalMessageKey);
    const {cover, description, id, updatedAt, variant = "analytics", doOperate,
        canOperate, navigate, renameProject, translate: tx} = props;
    const [displayName, setDisplayName] = useState(props.name);
    const [renameValue, setRenameValue] = useState<string | null>(null);
    const [savingName, setSavingName] = useState(false);
    const mounted = useRef(false);

    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);

    useEffect(() => {
        setDisplayName(props.name);
    }, [props.name]);

    const items: DropdownMenuItem[] = [
        {
            key: '1',
            label: tx('删除'),
            icon: <IconTrash/>,
            danger: true,
            onClick: () => doOperate(id, "del")
        },
        {
            key: '2',
            label: tx('复制'),
            icon: <IconCopyDocument/>,
            onClick: () => doOperate(id, "clone")
        },
        {
            key: '3',
            label: tx('重命名'),
            icon: <IconPencil/>,
            disabled: savingName,
            onClick: () => { if (canOperate()) setRenameValue(displayName); }
        },
        {
            key: '4',
            label: tx('编辑'),
            icon: <IconEditDocument/>,
            onClick: () => doOperate(id, "edit")
        },
        {
            key: '5',
            label: tx('预览'),
            icon: <IconEye/>,
            onClick: () => doOperate(id, "show")
        },
        {
            key: '6',
            label: tx('设置'),
            icon: <IconSettings/>,
            onClick: () => void navigate(`/home/projectSetting/${encodeURIComponent(id)}`, {state: {title: displayName}})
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

    const renderProjectIcon = () => {
        if (variant === "mimo") return <IconServer size={28}/>;
        if (variant === "map") return <IconMap size={28}/>;
        return <IconTextFile size={28}/>;
    }

    const getFallbackDescription = () => {
        if (variant === "mimo") return tx("MiMO 测试项目与性能评估");
        if (variant === "map") return tx("地理信息系统可视化项目");
        return `${displayName} ${tx("项目数据可视化看板系统")}`;
    }

    const renderFallbackDescription = () => {
        if (variant !== "analytics")
            return getFallbackDescription();
        return (
            <>
                <span>{displayName}</span>
                <span> {tx("项目数据可视化看板系统")}</span>
            </>
        );
    }

    const handleDoubleClick = (event: MouseEvent<HTMLDivElement>) => {
        if (renameValue !== null) {
            return;
        }

        const target = event.target;
        if (target instanceof Element && target.closest("button, input, textarea, select, [role='button'], [data-project-card-ignore-dblclick='true']")) {
            return;
        }

        doOperate(id, "edit");
    }

    return (
        <div className={`project-list-item project-item-${variant}`} onDoubleClick={handleDoubleClick}>
            <div className="project-item-cover" style={{backgroundImage: `url(${cover})`}}>
                <Dropdown menu={{items}} trigger={["click"]} placement="bottomRight">
                    <button className="project-cover-menu" type="button" data-project-card-ignore-dblclick="true" onClick={(event) => event.stopPropagation()}>
                        <IconEllipsisCircle size={22}/>
                    </button>
                </Dropdown>
            </div>
            <div className="project-item-content">
                <div className="project-item-icon">{renderProjectIcon()}</div>
                <div className="project-item-main">
                    <div className="project-title-row">
                        <div className="project-name">
                            {renameValue !== null ?
                                <div className="project-rename-input">
                                    <input
                                        autoFocus={true}
                                        value={renameValue}
                                        maxLength={PROJECT_NAME_MAX_LENGTH}
                                        onFocus={event => event.currentTarget.select()}
                                        onBlur={updateName}
                                        onKeyDown={(event) => {
                                            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                                                event.preventDefault();
                                                updateName();
                                            }
                                        }}
                                        onChange={(e) => setRenameValue(e.target.value)}
                                    />
                                </div> :
                                <div className="project-name-content" title={displayName}>{displayName}</div>
                            }
                        </div>
                <div className="project-update-time">{tx("编辑于")} {updatedAt || tx("暂无时间")}</div>
                    </div>
                    <div className="project-description" title={description || (variant === "analytics" ? undefined : getFallbackDescription())}>
                        {description || renderFallbackDescription()}
                    </div>
                </div>
            </div>
            {renameValue !== null && (
                <div className="project-item-rename-save"
                     onMouseDown={(event) => event.preventDefault()}
                     onClick={updateName}>
                    {tx("保存")}
                </div>
            )}
        </div>
    )
}
