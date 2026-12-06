/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {WorkbenchManagementHeader} from "@/shared/workbench/WorkbenchManagementHeader";
import {useWorkbenchListView} from "@/shared/workbench/useWorkbenchListView";
import workbench from "@/shared/workbench/WorkbenchManagement.module.less";
import type {IAiModel} from "@/api/AiModelApi.ts";
import {useWorkbenchLocale, type WorkbenchPageServices} from "@/shared/workbench/pageServices.ts";
import {LocalizedText} from "@datavisool/ui/basic";
import { observer } from "mobx-react";
import { useEffect, useState } from "react";
import type { MouseEvent } from "react";
import { Button, Dropdown, Empty, Input, Pagination } from "@datavisool/ui";
import type { DropdownMenuItem } from "@datavisool/ui";
import { IconBrain, IconCopyDocument, IconTrash, IconPencil, IconEllipsis, IconPlus, IconSearch } from "@datavisool/icons";
import {AiModelManagementStore} from "./AiModelManagementStore.ts";
import AiModelEditPanel from "./AiModelEditPanel.tsx";
import styles from "./AiModelManagement.module.less";
import { getAiModelProviderLabel, normalizeAiModelProviderId } from "@/util/ai-model-provider/AiModelProviderRegistry.ts";
import openAiIcon from "./assets/providers/openai.svg";
import qwenIcon from "./assets/providers/qwen.svg";
import kimiIcon from "./assets/providers/kimi.svg";
import glmIcon from "./assets/providers/glm.svg";
import miniMaxIcon from "./assets/providers/minimax.svg";
import doubaoIcon from "./assets/providers/doubao.svg";
import hunyuanIcon from "./assets/providers/hunyuan.svg";
import geminiIcon from "./assets/providers/gemini.svg";
import grokIcon from "./assets/providers/grok.svg";
import deepSeekIcon from "./assets/providers/deepseek.svg";
import mimoIcon from "./assets/providers/mimo.svg";
import anthropicIcon from "./assets/providers/anthropic.svg";
import ollamaIcon from "./assets/providers/ollama.svg";

const formatTemperature = (value?: number) => {
    if (typeof value !== "number" || Number.isNaN(value)) return "0.7";
    return value.toFixed(1);
};

const COPY_SUFFIX = "（复制）";
const COPY_NUMBERED_PREFIX = "（复制";
const COPY_SUFFIX_EN = " (copy)";
const COPY_NUMBERED_PREFIX_EN = " (copy ";

const providerIconMap: Partial<Record<ReturnType<typeof normalizeAiModelProviderId>, string>> = {
    openai: openAiIcon,
    qwen: qwenIcon,
    kimi: kimiIcon,
    glm: glmIcon,
    minimax: miniMaxIcon,
    doubao: doubaoIcon,
    hunyuan: hunyuanIcon,
    gemini: geminiIcon,
    grok: grokIcon,
    deepseek: deepSeekIcon,
    mimo: mimoIcon,
    anthropic: anthropicIcon,
    ollama: ollamaIcon,
};

const AiModelManagement = observer(({services}: {services: WorkbenchPageServices}) => {
    const {globalMessage} = services;
    const locale = useWorkbenchLocale(services);
    const tx = services.i18n.translate;
    const [aiModelManagementStore] = useState(() => new AiModelManagementStore(services));

    const formatTime = (value?: string | number[]) => {
        if (!value) return tx("暂无时间");
        const date = Array.isArray(value)
            ? (value.length >= 3 ? new Date(value[0], value[1] - 1, value[2], value[3] ?? 0, value[4] ?? 0, value[5] ?? 0) : new Date(NaN))
            : new Date(value.replace(" ", "T"));
        if (Number.isNaN(date.getTime())) return typeof value === "string" ? value : tx("暂无时间");
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");
        const hour = String(date.getHours()).padStart(2, "0");
        const minute = String(date.getMinutes()).padStart(2, "0");
        return `${month}/${day} ${hour}:${minute}`;
    };

    const getUnnamedModelName = () => tx("未命名模型");

    const buildCopyName = (sourceName: string | undefined, existingNames: Set<string>) => {
        const isEnUS = locale === "en-US";
        const copySuffix = isEnUS ? COPY_SUFFIX_EN : COPY_SUFFIX;
        const copyNumberedPrefix = isEnUS ? COPY_NUMBERED_PREFIX_EN : COPY_NUMBERED_PREFIX;
        const copyNumberedSuffix = isEnUS ? ")" : "）";
        const baseName = sourceName?.trim() || getUnnamedModelName();
        const normalizedBaseName = baseName.endsWith(copySuffix)
            ? baseName.slice(0, -copySuffix.length).trim() || getUnnamedModelName()
            : baseName;

        let nextName = `${normalizedBaseName}${copySuffix}`;
        let copyIndex = 2;
        while (existingNames.has(nextName)) {
            nextName = `${normalizedBaseName}${copyNumberedPrefix}${copyIndex}${copyNumberedSuffix}`;
            copyIndex += 1;
        }
        return nextName;
    };

    const { pageData, setCurrentItem, setModalVisible } = aiModelManagementStore;
    const { records, current, size, total } = pageData;
    const [view, setView] = useWorkbenchListView("datavisool-ai-model-view");
    const [selectedIds, setSelectedIds] = useState<string[]>([]);

    useEffect(() => {
        aiModelManagementStore.init();
        return () => aiModelManagementStore.destroy();
    }, [aiModelManagementStore]);

    useEffect(() => {
        setSelectedIds((prev) => {
            const availableIds = new Set(records.map((item) => item.id).filter((id): id is string => Boolean(id)));
            const retainedIds = prev.filter((id) => availableIds.has(id));
            if (retainedIds.length > 0) return retainedIds;
            const firstId = records[0]?.id;
            return firstId ? [firstId] : [];
        });
    }, [records]);

    const doSearch = (value?: string) => {
        aiModelManagementStore.searchValue = value?.trim() ?? "";
        aiModelManagementStore.pageData.current = 1;
        aiModelManagementStore.getList();
    };

    const toggleSelection = (id: string) => {
        setSelectedIds((prev) => (
            prev.includes(id)
                ? prev.filter((item) => item !== id)
                : [...prev, id]
        ));
    };

    const handleDelete = (id: string) => {
        services.globalModal.confirm({
            title: <LocalizedText source="删除确认"/>,
            content: <LocalizedText source="确定删除这个 AI 模型吗？删除后无法恢复，请谨慎操作。"/>,
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            onOk: async () => (await aiModelManagementStore.deleteModels([id])) || false,
        });
    };

    const handleBatchDelete = () => {
        if (selectedIds.length === 0) {
            globalMessage.warning(<LocalizedText source="请选择要删除的项目"/>);
            return;
        }

        services.globalModal.confirm({
            title: <LocalizedText source="删除确认"/>,
            content: <LocalizedText source="确定删除选中的 AI 模型吗？删除后无法恢复，请谨慎操作。"/>,
            okText: <LocalizedText source="确定"/>,
            cancelText: <LocalizedText source="取消"/>,
            onOk: async () => {
                if (!await aiModelManagementStore.deleteModels(selectedIds)) return false;
                setSelectedIds([]);
            },
        });
    };

    const copyText = (event: MouseEvent, value?: string) => {
        event.stopPropagation();
        const text = value?.trim();
        if (!text) return;
        if (!navigator.clipboard) return;
        navigator.clipboard.writeText(text).then(() => {
            globalMessage.success(<LocalizedText source="复制成功"/>);
        });
    };

    const handleCopy = (item: IAiModel) => {
        const existingNames = new Set(records
            .map((record) => record.name?.trim())
            .filter((name): name is string => Boolean(name)));
        const copyDraft: Partial<IAiModel> = {
            ...item,
            id: undefined,
            key: undefined,
            name: buildCopyName(item.name, existingNames),
            apiKey: "",
            hasApiKey: false,
            clearApiKey: 0,
            isDefault: 0,
        };

        setCurrentItem(copyDraft);
        setModalVisible(true);
    };

    return (
        <div className={`${workbench.page} ${styles.aiModelPage}`}>
            <WorkbenchManagementHeader
                title={tx("AI模型管理")} total={total} view={view} onViewChange={setView} translate={tx}
            >
                <Input
                    className={workbench.searchField}
                    controlClassName={workbench.searchControl}
                    placeholder={tx("搜索名称 / 提供商 / 接入地址")}
                    prefix={<IconSearch size={16}/>}
                    onPressEnter={(event) => doSearch(event.currentTarget.value)}
                />
                <Button
                    className={workbench.primaryButton}
                    type="primary"
                    icon={<IconPlus size={18} />}
                    onClick={() => setModalVisible(true)}
                >
                    {tx("新建模型")}
                </Button>
                <Button
                    className={workbench.secondaryButton}
                    type="default"
                    icon={<IconTrash size={18} />}
                    onClick={handleBatchDelete}
                >
                    {tx("删除")}
                </Button>
            </WorkbenchManagementHeader>

            <main>
                {records.length === 0 ? (
                    <div className={workbench.empty}>
                        <Empty title={null} description={tx("还没有 AI 模型配置")}>
                            <Button className={workbench.primaryButton} type="primary" icon={<IconPlus size={16}/>}
                                    onClick={() => setModalVisible(true)}>
                                {tx("新建模型")}
                            </Button>
                        </Empty>
                    </div>
                ) : (
                    <div className={`${workbench.collection} ${styles.models}`} data-view={view}>
                        {records.map((item) => {
                            const id = item.id!;
                            const isSelected = selectedIds.includes(id);
                            const providerId = normalizeAiModelProviderId(item.provider);
                            const providerLabel = tx(item.providerLabel || getAiModelProviderLabel(item.provider));
                            const providerIcon = providerIconMap[providerId];
                            const hasApiKey = Boolean(item.hasApiKey || item.apiKey?.trim());
                            const description = item.description?.trim();
                            const name = item.name || getUnnamedModelName();
                            const actionMenuItems: DropdownMenuItem[] = [
                                {
                                    key: "copy",
                                    label: tx("复制模型"),
                                    icon: <IconCopyDocument />,
                                    onClick: ({ domEvent }) => {
                                        domEvent.stopPropagation();
                                        handleCopy(item);
                                    },
                                },
                                {
                                    key: "delete",
                                    label: tx("删除"),
                                    icon: <IconTrash />,
                                    danger: true,
                                    onClick: ({ domEvent }) => {
                                        domEvent.stopPropagation();
                                        handleDelete(id);
                                    },
                                },
                            ];

                            return (
                                <article key={id} className={workbench.record} data-selected={isSelected}>
                                    <div className={workbench.recordHeader}>
                                        <button type="button"
                                                className={`${workbench.recordChoice} ${workbench.selectionButton}`}
                                                aria-label={isSelected ? tx("取消选择") : tx("选择模型")}
                                                aria-pressed={isSelected} onClick={() => toggleSelection(id)}/>
                                        <div className={workbench.recordTags}>
                                            <span className={workbench.badge} data-tone="accent">{providerLabel}</span>
                                            <span className={workbench.badge} data-tone={item.enabled !== 0 ? "positive" : undefined}>
                                                {item.enabled !== 0 ? tx("已启用") : tx("已停用")}
                                            </span>
                                            {item.isDefault === 1 && (
                                                <span className={workbench.badge} data-tone="warning">{tx("默认模型")}</span>
                                            )}
                                        </div>
                                    </div>
                                    <div className={workbench.recordMain}>
                                        <span className={workbench.recordIcon} aria-hidden="true">
                                            {providerIcon ? <img className={styles.providerIcon} src={providerIcon} alt=""/> : <IconBrain size={22}/>}
                                        </span>
                                        <div className={workbench.recordText}>
                                            <h2 title={name}>{name}</h2>
                                            <p title={item.baseUrl || ""}>{item.baseUrl || tx("未设置")}</p>
                                        </div>
                                        {item.baseUrl && (
                                            <button type="button" className={workbench.actionButton} aria-label={tx("复制地址")}
                                                    title={tx("复制地址")} onClick={(event) => copyText(event, item.baseUrl)}>
                                                <IconCopyDocument size={16}/>
                                            </button>
                                        )}
                                    </div>
                                    <div className={styles.details}>
                                        <dl className={styles.metrics}>
                                            <div><dt>API Key</dt><dd data-ready={hasApiKey}>{hasApiKey ? tx("已配置") : tx("未设置")}</dd></div>
                                            <div><dt>{tx("温度")}</dt><dd>{formatTemperature(item.temperature)}</dd></div>
                                            <div><dt>Token</dt><dd>{item.maxTokens ?? tx("按型号默认")}</dd></div>
                                        </dl>
                                        {description && <p className={styles.description} title={description}>{description}</p>}
                                        <span className={styles.footerTime}>{tx("更新于")} {formatTime(item.updateTime || item.createTime)}</span>
                                    </div>
                                    <div className={workbench.recordActions}>
                                        <button type="button" className={workbench.actionPrimary} onClick={() => {
                                            setCurrentItem(item);
                                            setModalVisible(true);
                                        }}>
                                            <IconPencil size={16}/>
                                            {tx("编辑")}
                                        </button>
                                        <Dropdown menu={{items: actionMenuItems}} trigger={["click"]} placement="bottomRight">
                                            <button type="button" className={workbench.actionButton} aria-label={tx("更多操作")} title={tx("更多操作")}>
                                                <IconEllipsis size={18}/>
                                            </button>
                                        </Dropdown>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}

                <div className={workbench.paginationBar}>
                    <Pagination
                        current={current}
                        pageSize={size}
                        total={total}
                        onChange={(page) => aiModelManagementStore.changeCurrentPage(page)}
                        showSizeChanger={false}
                        showTotal={(totalCount, range) => tx(`第 ${range[0]}-${range[1]} 条，共 ${totalCount} 条`)}
                        controlClassName={workbench.pagination}
                    />
                </div>
            </main>

            <AiModelEditPanel store={aiModelManagementStore} locale={locale} translate={tx}/>
        </div>
    );
});

export default AiModelManagement;
