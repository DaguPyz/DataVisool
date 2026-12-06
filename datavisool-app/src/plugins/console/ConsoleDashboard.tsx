/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent} from "react";
import {
    IconApi,
    IconArrowRight,
    IconBox,
    IconBrain,
    IconServer,
    IconDatabaseSettings,
    IconBell,
    IconCube,
    IconCodeFile,
    IconFolder,
    IconFontSize,
    IconHistory,
    IconPlus,
    IconSend,
    IconFilm
} from "@datavisool/icons";
import {Button} from "@datavisool/ui";
import type {ProjectCreationService} from "@datavisool/sdk/plugin/contracts/projectCreation";
import type {I18nBinding} from "@datavisool/sdk/plugin/contracts/i18n";
import styles from "./ConsoleDashboard.module.less";

interface ConsoleDashboardProps extends I18nBinding {
    readonly post: <T>(path: string, data: unknown, signal: AbortSignal) => Promise<T | null>;
    readonly pluginInventory: {
        canRead(): boolean;
        subscribeAccess(listener: () => void): () => void;
        read(signal: AbortSignal): Promise<number>;
    };
    readonly openProjectCreation: ProjectCreationService['open'];
    readonly canOperate: () => boolean;
    readonly navigate: (path: string) => Promise<void>;
}

type Translate = I18nBinding['i18n']['translate'];

type ResourceGroupKey = "creative" | "service";
type ActivityType = "project" | "font" | "video" | "model" | "script" | "ai-model" | "remote-component" | "database" | "api" | "release";

type DashboardRecord = {
    id?: string | number;
    name?: string;
    componentName?: string;
    createTime?: unknown;
    updateTime?: unknown;
};

type ProjectRecord = DashboardRecord;
type ResourceRecord = DashboardRecord;
type ReleaseRecord = DashboardRecord & {
    state?: boolean | number;
    encrypt?: boolean;
    expirationDate?: number | null;
    description?: string;
    des?: string;
};

type DashboardPage<T extends DashboardRecord> = {
    total?: number;
    records?: T[];
};

type DashboardCollection<T extends DashboardRecord> = {
    total: number;
    records: T[];
};

type DashboardData = {
    projects: DashboardCollection<ProjectRecord>;
    fonts: DashboardCollection<ResourceRecord>;
    videos: DashboardCollection<ResourceRecord>;
    models: DashboardCollection<ResourceRecord>;
    scripts: DashboardCollection<ResourceRecord>;
    aiModels: DashboardCollection<ResourceRecord>;
    remoteComponents: DashboardCollection<ResourceRecord>;
    databases: DashboardCollection<ResourceRecord>;
    apis: DashboardCollection<ResourceRecord>;
    releases: DashboardCollection<ReleaseRecord>;
    pluginCount: number | null;
};

type ResourceBreakdownItem = {
    key: string;
    label: string;
    value: number | null;
    percent: number;
    group: ResourceGroupKey;
    route: string;
};

type ResourceGroup = {
    key: ResourceGroupKey;
    label: string;
    items: ResourceBreakdownItem[];
};

type ActivityItem = {
    type: ActivityType;
    name: string;
    description: string;
    time: string;
    timestamp: number;
    id?: string | number;
    route: string;
};

type ActivityBucket = {
    date: Date;
    value: number;
};

const ACTIVITY_DAYS = 365;
const DAYS_PER_WEEK = 7;

function createEmptyCollection<T extends DashboardRecord>(): DashboardCollection<T> {
    return {total: 0, records: []};
}

function createEmptyDashboardData(): DashboardData {
    return {
        projects: createEmptyCollection<ProjectRecord>(),
        fonts: createEmptyCollection<ResourceRecord>(),
        videos: createEmptyCollection<ResourceRecord>(),
        models: createEmptyCollection<ResourceRecord>(),
        scripts: createEmptyCollection<ResourceRecord>(),
        aiModels: createEmptyCollection<ResourceRecord>(),
        remoteComponents: createEmptyCollection<ResourceRecord>(),
        databases: createEmptyCollection<ResourceRecord>(),
        apis: createEmptyCollection<ResourceRecord>(),
        releases: createEmptyCollection<ReleaseRecord>(),
        pluginCount: null
    };
}

function toCollection<T extends DashboardRecord>(page?: DashboardPage<T> | null): DashboardCollection<T> {
    const records = page?.records ?? [];
    const total = typeof page?.total === "number" && Number.isFinite(page.total)
        ? Math.max(0, Math.floor(page.total))
        : records.length;
    return {total, records};
}

function parseDashboardDate(value: unknown): Date | null {
    if (Array.isArray(value) && value.length >= 3) {
        const [year, month, day, hour = 0, minute = 0, second = 0, nanosecond = 0] = value.map(Number);
        if (![year, month, day, hour, minute, second, nanosecond].every(Number.isFinite)) return null;
        const date = new Date(year, month - 1, day, hour, minute, second, Math.floor(nanosecond / 1_000_000));
        return Number.isNaN(date.getTime()) ? null : date;
    }
    if (typeof value !== "string" && typeof value !== "number") return null;
    const date = new Date(typeof value === "string" ? value.replace(" ", "T") : value);
    return Number.isNaN(date.getTime()) ? null : date;
}

function parseTimestamp(value: unknown): number | null {
    return parseDashboardDate(value)?.getTime() ?? null;
}

function getRecordTimestamp(record: DashboardRecord): number | null {
    return parseTimestamp(record.updateTime) ?? parseTimestamp(record.createTime);
}

function getStartOfDay(value: Date): number {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
}

function getDailyActivity(records: DashboardRecord[], now: number): ActivityBucket[] {
    const today = new Date(now);
    const bucketsByDay = new Map<number, ActivityBucket>();
    const buckets = Array.from({length: ACTIVITY_DAYS}, (_, index) => {
        const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ACTIVITY_DAYS + 1 + index);
        const bucket = {date, value: 0};
        bucketsByDay.set(date.getTime(), bucket);
        return bucket;
    });

    for (const record of records) {
        const timestamp = getRecordTimestamp(record);
        if (timestamp === null || timestamp > now) continue;
        const bucket = bucketsByDay.get(getStartOfDay(new Date(timestamp)));
        if (bucket) bucket.value += 1;
    }
    return buckets;
}

function ActivityHeatmap({buckets, label, unit, locale, ready}: {
    buckets: ActivityBucket[];
    label: string;
    unit: string;
    locale: string;
    ready: boolean;
}) {
    const leadingDays = (buckets[0].date.getDay() + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK;
    const weeks = Math.ceil((leadingDays + buckets.length) / DAYS_PER_WEEK);
    const [focusedDay, setFocusedDay] = useState(buckets.length - 1);
    const {dates, months} = useMemo(() => {
        const dayFormat = new Intl.DateTimeFormat(locale);
        const monthFormat = new Intl.DateTimeFormat(locale, {month: "short"});
        const countFormat = new Intl.NumberFormat(locale);
        return {
            dates: buckets.map(({date, value}) => `${dayFormat.format(date)} · ${countFormat.format(value)} ${unit}`),
            months: buckets.flatMap(({date}, index) => date.getDate() === 1
                ? [{column: Math.floor((leadingDays + index) / DAYS_PER_WEEK) + 1, text: monthFormat.format(date)}]
                : [])
        };
    }, [buckets, leadingDays, locale, unit]);

    function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
        const weekday = (leadingDays + focusedDay) % DAYS_PER_WEEK;
        const offsets: Partial<Record<string, number>> = {
            ArrowLeft: -DAYS_PER_WEEK,
            ArrowRight: DAYS_PER_WEEK,
            ArrowUp: weekday > 0 ? -1 : 0,
            ArrowDown: weekday < DAYS_PER_WEEK - 1 ? 1 : 0
        };
        const offset = offsets[event.key];
        if (offset === undefined) return;
        event.preventDefault();
        const next = focusedDay + offset;
        if (next !== focusedDay && next >= 0 && next < buckets.length) {
            event.currentTarget.querySelector<HTMLElement>(`[data-activity-day="${next}"]`)?.focus();
        }
    }

    return (
        <div className={styles.activityHeatmapViewport}>
            <div className={styles.activityHeatmap} style={{"--activity-weeks": weeks} as CSSProperties}>
                <div role="grid" aria-label={label} aria-colcount={weeks} aria-hidden={!ready || undefined} onKeyDown={moveFocus}>
                    {Array.from({length: DAYS_PER_WEEK}, (_, weekday) => (
                        <div className={styles.activityHeatmapRow} role="row" key={weekday}>
                            {Array.from({length: weeks}, (_, week) => {
                                const index = week * DAYS_PER_WEEK + weekday - leadingDays;
                                const day = buckets[index];
                                if (!day) return <span key={week} className={styles.activityHeatmapCell} aria-hidden="true"/>;
                                const value = ready ? day.value : 0;
                                return (
                                    <span
                                        key={week}
                                        className={styles.activityHeatmapCell}
                                        role="gridcell"
                                        aria-colindex={week + 1}
                                        aria-label={ready ? dates[index] : undefined}
                                        title={ready ? dates[index] : undefined}
                                        tabIndex={ready && focusedDay === index ? 0 : -1}
                                        data-activity-day={index}
                                        data-count={value}
                                        data-level={Math.min(value, 4)}
                                        onFocus={() => setFocusedDay(index)}
                                    />
                                );
                            })}
                        </div>
                    ))}
                </div>
                <div className={styles.activityHeatmapMonths} aria-hidden="true">
                    {months.map(({column, text}) => (
                        <span key={column} style={{gridColumnStart: column}} data-end={column > weeks - 3}>{text}</span>
                    ))}
                </div>
            </div>
        </div>
    );
}

function ResourceOverview({groups, total, locale, tx, isLoading, hasLoadError, navigate}: {
    groups: ResourceGroup[];
    total: number;
    locale: string;
    tx: Translate;
    isLoading: boolean;
    hasLoadError: boolean;
    navigate: ConsoleDashboardProps["navigate"];
}) {
    const legendId = useId();
    const [hoveredKey, setHoveredKey] = useState<string | null>(null);
    const [focusedKey, setFocusedKey] = useState<string | null>(null);
    const highlightedKey = hoveredKey ?? focusedKey;
    const segments = groups.flatMap(({items}) => items).filter(
        (item): item is ResourceBreakdownItem & {value: number} => item.value !== null && item.value > 0
    );
    const hasHighlight = segments.some(({key}) => key === highlightedKey);
    const pending = isLoading && total === 0;
    const totalLabel = tx("资源总量");
    const totalValue = pending ? "—" : total.toLocaleString(locale);
    const centerLabel = pending ? tx("正在加载数据") : total === 0 && !hasLoadError ? tx("暂无资源") : totalLabel;
    const unit = tx("项");
    let offset = 0;

    return (
        <article className={styles.resourceOverviewCard}>
            <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>{tx("资源概览")}</h2>
            </div>
            <div className={styles.resourceOverviewBody}>
                <div className={styles.resourceRing}>
                    <svg
                        className={styles.resourceRingPlot}
                        viewBox="0 0 200 200"
                        role="img"
                        aria-label={tx("资源占比")}
                        data-highlighted={hasHighlight}
                    >
                        <circle className={styles.resourceRingTrack} cx={100} cy={100} r={82}/>
                        <g transform="rotate(-90 100 100)">
                            {segments.map((item) => {
                                const share = item.value / total * 100;
                                const seam = segments.length > 1 ? Math.min(0.55, share / 4) : 0;
                                const start = offset + seam / 2;
                                const summary = `${item.label} · ${item.value.toLocaleString(locale)} ${unit} · ${item.percent.toLocaleString(locale)}%`;
                                offset += share;
                                return (
                                    <circle
                                        className={styles.resourceRingSegment}
                                        cx={100}
                                        cy={100}
                                        r={82}
                                        pathLength={100}
                                        strokeDasharray={`${share - seam} 100`}
                                        strokeDashoffset={-start}
                                        data-resource={item.key}
                                        data-highlighted={highlightedKey === item.key}
                                        key={item.key}
                                        onMouseEnter={() => setHoveredKey(item.key)}
                                        onMouseLeave={() => setHoveredKey(null)}
                                    >
                                        <title>{summary}</title>
                                    </circle>
                                );
                            })}
                        </g>
                    </svg>
                    <div
                        className={styles.resourceOverviewTotal}
                        aria-label={pending ? centerLabel : `${totalLabel} ${totalValue} ${unit}`}
                    >
                        <strong>{totalValue}</strong>
                        <span>{centerLabel}</span>
                    </div>
                </div>
                <div className={styles.resourceLegend}>
                    {groups.map((group) => (
                        <section className={styles.resourceGroup} key={group.key}>
                            <header className={styles.resourceGroupHeader}>
                                <h3>{group.label}</h3>
                                <span>{pending ? "—" : `${group.items.reduce((sum, item) => sum + (item.value ?? 0), 0).toLocaleString(locale)} ${unit}`}</span>
                            </header>
                            {group.items.map((item) => {
                                const valueId = `${legendId}-${item.key}`;
                                const {value} = item;
                                const unavailable = pending || value === null;
                                return (
                                    <button
                                        className={styles.resourceLegendItem}
                                        aria-label={`${tx("查看")} ${item.label}`}
                                        aria-describedby={valueId}
                                        data-resource={item.key}
                                        data-empty={unavailable || value === 0}
                                        data-highlighted={value !== null && value > 0 && highlightedKey === item.key}
                                        key={item.key}
                                        type="button"
                                        onMouseEnter={() => setHoveredKey(item.key)}
                                        onMouseLeave={() => setHoveredKey(null)}
                                        onFocus={() => setFocusedKey(item.key)}
                                        onBlur={() => setFocusedKey(null)}
                                        onClick={() => navigate(item.route)}
                                    >
                                        <span className={styles.resourceLegendLabel}>
                                            <span className={styles.resourceSwatch} aria-hidden="true"/>
                                            <span>{item.label}</span>
                                        </span>
                                        <span className={styles.resourceLegendMeta} id={valueId}>
                                            <strong>{unavailable ? "—" : value.toLocaleString(locale)}</strong>
                                            <span>{unavailable ? "—" : `${item.percent.toLocaleString(locale)}%`}</span>
                                        </span>
                                    </button>
                                );
                            })}
                        </section>
                    ))}
                </div>
            </div>
        </article>
    );
}

function formatDateTime(value: unknown): string {
    const timestamp = parseTimestamp(value);
    if (timestamp === null) return "-";
    const date = new Date(timestamp);
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const hours = `${date.getHours()}`.padStart(2, "0");
    const minutes = `${date.getMinutes()}`.padStart(2, "0");
    return `${date.getFullYear()}/${month}/${day} ${hours}:${minutes}`;
}

function getDisplayName(record: DashboardRecord, fallback: string): string {
    return record.name?.trim() || record.componentName?.trim() || fallback;
}

function getReleaseDescription(record: ReleaseRecord, tx: Translate): string {
    return record.description?.trim() || record.des?.trim() || tx("未填写项目描述");
}

function formatExpiration(value: number | null | undefined, tx: Translate): string {
    return value && value > 0 ? `${value} ${tx("天")}` : tx("永久");
}

function isReleaseActive(state?: boolean | number): boolean {
    return state === true || state === 1;
}

export default function ConsoleDashboard({i18n, subscribeLocale, post, pluginInventory, openProjectCreation, canOperate, navigate}: ConsoleDashboardProps) {
    const locale = useSyncExternalStore(subscribeLocale, i18n.getLocale);
    const canViewPlugins = useSyncExternalStore(pluginInventory.subscribeAccess, pluginInventory.canRead);
    const tx = i18n.translate;
    const [dashboardData, setDashboardData] = useState<DashboardData>(createEmptyDashboardData);
    const [isLoading, setIsLoading] = useState(true);
    const [hasLoadError, setHasLoadError] = useState(false);
    const pageLifetime = useRef<AbortController>();
    const pendingRead = useRef<AbortController>();

    const loadDashboardData = useCallback(async () => {
        if (!canOperate() || !pageLifetime.current || pageLifetime.current.signal.aborted) return;
        pendingRead.current?.abort();
        const request = new AbortController();
        pendingRead.current = request;
        const {signal} = request;
        setIsLoading(true);
        setHasLoadError(false);
        try {
            const [
                projectsRes,
                fontsRes,
                videosRes,
                modelsRes,
                scriptsRes,
                aiModelsRes,
                remoteComponentsRes,
                databasesRes,
                apisRes,
                releasesRes,
                pluginsRes
            ] = await Promise.allSettled([
                post<DashboardPage<ProjectRecord> | null>("/api/project/pageList", {current: 1, size: 50}, signal),
                post<DashboardPage<ResourceRecord> | null>("/api/font/pageList", {current: 1, size: 50}, signal),
                post<DashboardPage<ResourceRecord> | null>("/api/video/page", {current: 1, size: 50}, signal),
                post<DashboardPage<ResourceRecord> | null>("/api/model/page", {current: 1, size: 50}, signal),
                post<DashboardPage<ResourceRecord> | null>("/api/dynamicScript/pageList", {current: 1, size: 50}, signal),
                post<DashboardPage<ResourceRecord> | null>("/api/aiModel/pageList", {current: 1, size: 50}, signal),
                post<DashboardPage<ResourceRecord> | null>("/api/remote/component/pageList", {current: 1, size: 50}, signal),
                post<DashboardPage<ResourceRecord> | null>("/api/commonDatabase/pageList", {current: 1, size: 50}, signal),
                post<DashboardPage<ResourceRecord> | null>("/api/commonApi/pageList", {current: 1, size: 50}, signal),
                post<DashboardPage<ReleaseRecord> | null>("/api/release/pageList", {current: 1, size: 50}, signal),
                canViewPlugins ? pluginInventory.read(signal) : Promise.resolve(null)
            ]);
            if (signal.aborted) return;
            const getCollection = <T extends DashboardRecord>(result: PromiseSettledResult<DashboardPage<T> | null>): DashboardCollection<T> => (
                result.status === "fulfilled" ? toCollection(result.value) : createEmptyCollection<T>()
            );
            const hasFailedRequest = [
                projectsRes,
                fontsRes,
                videosRes,
                modelsRes,
                scriptsRes,
                aiModelsRes,
                remoteComponentsRes,
                databasesRes,
                apisRes,
                releasesRes
            ]
                .some((result) => result.status === "rejected" || result.value === null);

            setDashboardData({
                projects: getCollection(projectsRes),
                fonts: getCollection(fontsRes),
                videos: getCollection(videosRes),
                models: getCollection(modelsRes),
                scripts: getCollection(scriptsRes),
                aiModels: getCollection(aiModelsRes),
                remoteComponents: getCollection(remoteComponentsRes),
                databases: getCollection(databasesRes),
                apis: getCollection(apisRes),
                releases: getCollection(releasesRes),
                pluginCount: pluginsRes.status === "fulfilled" ? pluginsRes.value : null
            });
            setHasLoadError(hasFailedRequest || pluginsRes.status === "rejected");
        } catch (error) {
            if (!signal.aborted) {
                console.error("Failed to fetch dashboard data", error);
                setHasLoadError(true);
            }
        } finally {
            if (pendingRead.current === request) pendingRead.current = undefined;
            if (!signal.aborted) setIsLoading(false);
        }
    }, [canOperate, canViewPlugins, pluginInventory, post]);

    useEffect(() => {
        const lifetime = new AbortController();
        pageLifetime.current = lifetime;
        void loadDashboardData();
        return () => {
            lifetime.abort();
            pendingRead.current?.abort();
        };
    }, [loadDashboardData]);

    const dailyActivity = useMemo(() => getDailyActivity([
        ...dashboardData.projects.records,
        ...dashboardData.fonts.records,
        ...dashboardData.videos.records,
        ...dashboardData.models.records,
        ...dashboardData.scripts.records,
        ...dashboardData.aiModels.records,
        ...dashboardData.remoteComponents.records,
        ...dashboardData.databases.records,
        ...dashboardData.apis.records,
        ...dashboardData.releases.records
    ], Date.now()), [dashboardData]);

    const counts = useMemo(() => ({
        projects: dashboardData.projects.total,
        fonts: dashboardData.fonts.total,
        videos: dashboardData.videos.total,
        models: dashboardData.models.total,
        scripts: dashboardData.scripts.total,
        aiModels: dashboardData.aiModels.total,
        remoteComponents: dashboardData.remoteComponents.total,
        databases: dashboardData.databases.total,
        apis: dashboardData.apis.total,
        releases: dashboardData.releases.total
    }), [dashboardData]);

    const {resourceGroups, resourceTotal} = useMemo(() => {
        void locale;
        const items: Omit<ResourceBreakdownItem, "percent">[] = [
            {key: "fonts", label: tx("字体"), value: counts.fonts, group: "creative", route: "/home/font"},
            {key: "videos", label: tx("视频"), value: counts.videos, group: "creative", route: "/home/videoResource"},
            {key: "models", label: tx("3D 模型"), value: counts.models, group: "creative", route: "/home/modelResource"},
            {key: "scripts", label: tx("动态脚本"), value: counts.scripts, group: "creative", route: "/home/dynamicScript"},
            {key: "ai-models", label: tx("AI模型"), value: counts.aiModels, group: "service", route: "/home/aiModel"},
            {key: "remote-components", label: tx("服务器组件"), value: counts.remoteComponents, group: "service", route: "/home/remoteComponent"},
            {key: "databases", label: tx("数据库"), value: counts.databases, group: "service", route: "/home/database"},
            {key: "apis", label: tx("API"), value: counts.apis, group: "service", route: "/home/api"}
        ];
        if (canViewPlugins) {
            items.push({
                key: "plugins",
                label: tx("插件"),
                value: dashboardData.pluginCount,
                group: "service",
                route: "/home/plugins"
            });
        }
        const total = items.reduce((sum, item) => sum + (item.value ?? 0), 0);
        const breakdown = items
            .sort((left, right) => Number((right.value ?? 0) > 0) - Number((left.value ?? 0) > 0))
            .map((item) => ({
                ...item,
                percent: total > 0 ? Math.round((item.value ?? 0) / total * 1000) / 10 : 0
            }));
        const groups: ResourceGroup[] = [
            {key: "creative", label: tx("创作资源"), items: breakdown.filter((item) => item.group === "creative")},
            {key: "service", label: tx("服务资源"), items: breakdown.filter((item) => item.group === "service")}
        ];
        groups.sort((left, right) =>
            Number(right.items.some((item) => (item.value ?? 0) > 0)) - Number(left.items.some((item) => (item.value ?? 0) > 0)));
        return {resourceGroups: groups, resourceTotal: total};
    }, [canViewPlugins, counts, dashboardData.pluginCount, locale, tx]);
    const activityCount = dailyActivity.reduce((total, bucket) => total + bucket.value, 0);
    const activityStatus = isLoading ? tx("正在加载数据")
        : hasLoadError && activityCount === 0 ? tx("更新数据暂不可用") : null;

    const totals = [
        {
            key: "projects",
            label: tx("项目总数"),
            description: tx("当前可访问的项目"),
            value: counts.projects,
            unit: tx("个"),
            icon: IconFolder
        },
        {
            key: "resources",
            label: tx("资源总量"),
            description: tx("创作与服务资源"),
            value: resourceTotal,
            unit: tx("项"),
            icon: IconBox
        },
        {
            key: "releases",
            label: tx("已发布版本"),
            value: counts.releases,
            unit: tx("个"),
            icon: IconSend
        }
    ];

    const recentActivities = useMemo<ActivityItem[]>(() => {
        void locale;
        const createActivity = (
            record: DashboardRecord,
            type: ActivityType,
            description: string,
            route: string,
            fallback: string
        ): ActivityItem | null => {
            const timestamp = getRecordTimestamp(record);
            if (timestamp === null) return null;
            return {
                type,
                name: getDisplayName(record, fallback),
                description,
                time: formatDateTime(timestamp),
                timestamp,
                id: record.id,
                route
            };
        };

        const activities = [
            ...dashboardData.projects.records.map((record) => createActivity(record, "project", tx("更新了项目配置"), "/home/server", tx("未命名项目"))),
            ...dashboardData.fonts.records.map((record) => createActivity(record, "font", tx("更新了字体资源"), "/home/font", tx("未命名字体"))),
            ...dashboardData.videos.records.map((record) => createActivity(record, "video", tx("更新了视频资源"), "/home/videoResource", tx("未命名视频"))),
            ...dashboardData.models.records.map((record) => createActivity(record, "model", tx("更新了 3D 模型资源"), "/home/modelResource", tx("未命名模型"))),
            ...dashboardData.scripts.records.map((record) => createActivity(record, "script", tx("更新了动态脚本"), "/home/dynamicScript", tx("未命名脚本"))),
            ...dashboardData.aiModels.records.map((record) => createActivity(record, "ai-model", tx("更新了 AI 模型"), "/home/aiModel", tx("未命名 AI 模型"))),
            ...dashboardData.remoteComponents.records.map((record) => createActivity(record, "remote-component", tx("更新了服务器组件"), "/home/remoteComponent", tx("未命名服务器组件"))),
            ...dashboardData.databases.records.map((record) => createActivity(record, "database", tx("更新了数据库配置"), "/home/database", tx("未命名数据库"))),
            ...dashboardData.apis.records.map((record) => createActivity(record, "api", tx("更新了 API 配置"), "/home/api", tx("未命名 API"))),
            ...dashboardData.releases.records.map((record) => createActivity(record, "release", tx("更新了发布记录"), "/home/releaseManagement", tx("未命名发布")))
        ];
        return activities
            .filter((activity): activity is ActivityItem => activity !== null)
            .sort((left, right) => right.timestamp - left.timestamp)
            .slice(0, 5);
    }, [dashboardData, locale, tx]);

    const recentReleases = useMemo(() => dashboardData.releases.records
        .map((record, index) => ({record, index, timestamp: getRecordTimestamp(record)}))
        .filter((item) => item.timestamp !== null)
        .sort((left, right) => (right.timestamp as number) - (left.timestamp as number))
        .slice(0, 5), [dashboardData.releases.records]);

    const renderActivityIcon = (type: ActivityType) => {
        if (type === "project") return <IconFolder size={16}/>;
        if (type === "font") return <IconFontSize size={16}/>;
        if (type === "video") return <IconFilm size={16}/>;
        if (type === "model") return <IconCube size={16}/>;
        if (type === "script") return <IconCodeFile size={16}/>;
        if (type === "ai-model") return <IconBrain size={16}/>;
        if (type === "remote-component") return <IconServer size={16}/>;
        if (type === "database") return <IconDatabaseSettings size={16}/>;
        if (type === "api") return <IconApi size={16}/>;
        return <IconSend size={16}/>;
    };

    const handleCreateProject = async () => {
        const signal = pageLifetime.current?.signal;
        if (!signal || !canOperate()) return;
        const id = await openProjectCreation(signal);
        if (!id || signal.aborted) return;
        await loadDashboardData();
        if (!signal.aborted) await navigate(`/designer?id=${id}`);
    };

    return (
        <div className={styles.dashboard} aria-busy={isLoading}>
            <header className={styles.dashboardHeader}>
                <div className={styles.headerCopy}>
                    <h1 className={styles.headerTitle}>{tx("控制台")}</h1>
                    <p className={styles.headerDescription}>{tx("查看项目、资源和发布状态")}</p>
                </div>
                <div className={styles.headerActions}>
                    <button
                        className={styles.notificationButton}
                        type="button"
                        disabled
                        aria-label={tx("通知功能暂未开放")}
                        title={tx("通知功能暂未开放")}
                    >
                        <IconBell size={16} aria-hidden="true"/>
                    </button>
                    <Button
                        className={styles.newProjectButton}
                        type="primary"
                        icon={<IconPlus size={16} aria-hidden="true"/>}
                        onClick={() => void handleCreateProject()}
                    >
                        {tx("新建项目")}
                    </Button>
                </div>
            </header>

            {hasLoadError && (
                <div className={styles.dashboardNotice} role="alert">
                    <span>{tx("部分数据加载失败，请稍后重试")}</span>
                    <button type="button" onClick={() => void loadDashboardData()}>{tx("重新加载")}</button>
                </div>
            )}

            <section className={styles.kpiOverview} aria-label={tx("核心指标")}>
                <div className={styles.kpiTotals}>
                    {totals.map(({key, label, description, value, unit, icon: Icon}) => (
                        <article className={styles.kpiTotal} key={key} data-metric={key}>
                            <h2 className={styles.kpiLabel} title={description}>
                                <Icon size={18} aria-hidden="true"/>
                                <span>{label}</span>
                            </h2>
                            <div className={styles.kpiReading}>
                                <strong className={styles.kpiValue}>{value.toLocaleString(locale)}</strong>
                                <span>{unit}</span>
                            </div>
                        </article>
                    ))}
                </div>

                <article className={styles.kpiActivity}>
                    <header className={styles.kpiActivityHeader}>
                        <h2 className={styles.kpiLabel} title={tx("项目、资源与发布")}>
                            <IconHistory size={16} aria-hidden="true"/>
                            <span>{tx("近一年更新")}</span>
                        </h2>
                        <div className={styles.kpiActivityValue}>
                            {activityStatus ?? <>
                                <strong>{activityCount.toLocaleString(locale)}</strong>
                                <span>{tx("项")}</span>
                            </>}
                        </div>
                    </header>
                    <ActivityHeatmap
                        buckets={dailyActivity}
                        label={tx("每日更新热力图")}
                        unit={tx("项更新")}
                        locale={locale}
                        ready={activityStatus === null}
                    />
                </article>
            </section>

            <section className={styles.dashboardContentGrid}>
                <ResourceOverview
                    groups={resourceGroups}
                    total={resourceTotal}
                    locale={locale}
                    tx={tx}
                    isLoading={isLoading}
                    hasLoadError={hasLoadError}
                    navigate={navigate}
                />

                <article className={styles.recentUpdatesCard}>
                    <div className={styles.sectionHeader}>
                        <h2 className={styles.sectionTitle}>{tx("最近更新")}</h2>
                        <button className={styles.sectionLink} type="button" onClick={() => navigate("/home/server")}>
                            {tx("查看全部")}
                            <IconArrowRight size={14} aria-hidden="true"/>
                        </button>
                    </div>
                    <div className={styles.updatesList}>
                        {isLoading ? (
                            <div className={styles.loadingState} role="status">{tx("正在加载数据")}</div>
                        ) : recentActivities.length === 0 ? (
                            <div className={styles.emptyState}>{tx("暂无最近更新")}</div>
                        ) : recentActivities.map((item, index) => (
                            <button
                                className={styles.updateItem}
                                data-type={item.type}
                                key={`${item.type}-${item.id ?? item.name}-${index}`}
                                type="button"
                                onClick={() => navigate(item.route)}
                            >
                                <span className={styles.updateItemIcon} aria-hidden="true">{renderActivityIcon(item.type)}</span>
                                <span className={styles.updateItemMain}>
                                    <strong className={styles.updateItemTitle}>{item.name}</strong>
                                    <span className={styles.updateItemDescription}>{item.description}</span>
                                </span>
                                <time className={styles.updateItemTime}>{item.time}</time>
                            </button>
                        ))}
                    </div>
                </article>
            </section>

            <section className={styles.recentReleasesCard}>
                <div className={styles.sectionHeader}>
                    <h2 className={styles.sectionTitle}>{tx("最近发布")}</h2>
                    <button className={styles.sectionLink} type="button" onClick={() => navigate("/home/releaseManagement")}>
                        {tx("查看全部")}
                        <IconArrowRight size={14} aria-hidden="true"/>
                    </button>
                </div>
                {isLoading || recentReleases.length === 0 ? (
                    <div className={styles.releasePlaceholder} role={isLoading ? "status" : undefined}>
                        {isLoading ? tx("正在加载数据") : tx("暂无发布记录")}
                    </div>
                ) : (
                    <div className={styles.releaseTableWrap} role="region" aria-label={tx("最近发布")} tabIndex={0}>
                        <table className={styles.releaseTable}>
                            <thead>
                                <tr>
                                    <th scope="col">{tx("项目名称")}</th>
                                    <th scope="col">{tx("发布内容")}</th>
                                    <th scope="col">{tx("发布时间")}</th>
                                    <th scope="col">{tx("有效期")}</th>
                                    <th scope="col">{tx("状态")}</th>
                                    <th scope="col">{tx("操作")}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {recentReleases.map(({record, index, timestamp}) => {
                                    const name = getDisplayName(record, tx("未命名发布"));
                                    const description = getReleaseDescription(record, tx);
                                    const state = record.state == null ? "unknown" : isReleaseActive(record.state) ? "published" : "disabled";
                                    return (
                                        <tr key={`${record.id ?? record.name ?? "release"}-${index}`}>
                                            <td className={styles.releaseProjectName} title={name}>{name}</td>
                                            <td className={styles.releaseDescription} title={description}>{description}</td>
                                            <td>{formatDateTime(timestamp)}</td>
                                            <td>{formatExpiration(record.expirationDate, tx)}</td>
                                            <td>
                                                <span className={styles.releaseStatus} data-state={state}>
                                                    {state === "unknown" ? "—" : state === "published" ? tx("已发布") : tx("已停用")}
                                                </span>
                                            </td>
                                            <td>
                                                <button className={styles.releaseAction} type="button" onClick={() => navigate("/home/releaseManagement")}>
                                                    {tx("查看")}
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

        </div>
    );
}
