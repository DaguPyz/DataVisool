/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {
    ProjectComponentDefinition, ProjectLoadTarget, RemoteProjectComponent,
} from '@datavisool/sdk/plugin/contracts/projectLoading';
import AssetUrlUtil from '@/util/AssetUrlUtil.ts';
import {
    clearRemoteComponentRegistration, registerLegacyRemoteBaseUrl, serializeRemoteComponentRegistration,
} from './remoteComponentBridge.ts';

interface RemoteScript {
    readonly definition: ProjectComponentDefinition;
    readonly tag: HTMLScriptElement;
    readonly releaseBaseUrl?: () => void;
    owners: number;
}

// The same browser script may serve a root project and several referenced screens.
const remoteScripts = new Map<string, RemoteScript>();

export function getRemoteScriptId(url: string): string {
    const normalized = AssetUrlUtil.toLoadableUrl(url).replace(/\\/g, '/').split(/[?#]/)[0];
    try {
        return new URL(normalized, document.baseURI).href;
    } catch {
        return normalized;
    }
}

function loadScript(tag: HTMLScriptElement, signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
        signal.throwIfAborted();
        const complete = (error?: unknown) => {
            tag.onload = null;
            tag.onerror = null;
            signal.removeEventListener('abort', abort);
            if (error) reject(error);
            else resolve();
        };
        const abort = () => {
            tag.remove();
            complete(signal.reason ?? new DOMException('Script load aborted', 'AbortError'));
        };
        tag.onload = () => complete();
        tag.onerror = () => complete(new Error(`Failed to load script: ${tag.src}`));
        signal.addEventListener('abort', abort, {once: true});
        try {
            document.body.appendChild(tag);
        } catch (error) {
            complete(error);
        }
    });
}

export default class ProjectBrowserResources {
    private readonly fonts = new Set<FontFace>();
    private readonly scripts = new Set<HTMLScriptElement>();
    private readonly remoteIds = new Set<string>();

    constructor(private readonly signal: AbortSignal) {}

    installFonts(fonts: readonly {name: string; url: string}[]): void {
        if (this.signal.aborted) return;
        for (const {name, url} of fonts) void this.installFont(name, url);
    }

    private async installFont(name: string, url: string): Promise<void> {
        try {
            const font = await new FontFace(name, `url(${AssetUrlUtil.toLoadableUrl(url)})`).load();
            if (this.signal.aborted) return;
            document.fonts.add(font);
            this.fonts.add(font);
        } catch (error) {
            if (!this.signal.aborted) console.error(`加载字体 "${name}" 失败`, error);
        }
    }

    async appendDynamicScript(url: string, assets?: Record<string, string>): Promise<void> {
        const tag = document.createElement('script');
        tag.src = AssetUrlUtil.toLoadableUrl(url);
        if (assets) tag.dataset.datavisoolAssets = JSON.stringify(assets);
        tag.async = true;
        try {
            await loadScript(tag, this.signal);
            this.signal.throwIfAborted();
            this.scripts.add(tag);
        } catch (error) {
            tag.remove();
            if (!this.signal.aborted) console.error(`动态脚本加载失败: ${tag.src}`, error);
        }
    }

    loadRemoteComponent(resource: RemoteProjectComponent, target: Pick<ProjectLoadTarget, 'registerRemoteComponent'>): Promise<void> {
        return serializeRemoteComponentRegistration(async token => {
            if (this.signal.aborted || this.remoteIds.has(resource.id)) return;
            const existing = remoteScripts.get(resource.id);
            if (existing) {
                target.registerRemoteComponent(existing.definition, resource);
                this.signal.throwIfAborted();
                existing.owners++;
                this.remoteIds.add(resource.id);
                return;
            }
            if (!resource.url) throw new Error('Script URL is required.');
            const tag = document.createElement('script');
            tag.src = AssetUrlUtil.toLoadableUrl(resource.url);
            tag.async = true;
            tag.type = 'text/javascript';
            tag.setAttribute('data-id', resource.id);
            const normalized = tag.src.split(/[?#]/)[0];
            const separator = normalized.lastIndexOf('/');
            const entryFileName = normalized.slice(separator + 1);
            const baseUrl = normalized.slice(0, separator + 1);
            let releaseBaseUrl: (() => void) | undefined;
            try {
                clearRemoteComponentRegistration(token);
                if (entryFileName && baseUrl) {
                    releaseBaseUrl = registerLegacyRemoteBaseUrl({}, entryFileName, baseUrl);
                    tag.setAttribute('data-datavisool-remote-base-url', baseUrl);
                }
                await loadScript(tag, this.signal);
                this.signal.throwIfAborted();
                const definition = window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ as ProjectComponentDefinition | undefined;
                if (!definition) throw new Error('Remote component not found on window.');
                target.registerRemoteComponent(definition, resource);
                this.signal.throwIfAborted();
                remoteScripts.set(resource.id, {definition, tag, releaseBaseUrl, owners: 1});
                this.remoteIds.add(resource.id);
            } catch (error) {
                try { tag.remove(); } finally { releaseBaseUrl?.(); }
                throw error;
            } finally {
                clearRemoteComponentRegistration(token);
            }
        });
    }

    dispose(): void {
        const errors: unknown[] = [];
        for (const font of this.fonts) {
            try { document.fonts.delete(font); } catch (error) { errors.push(error); }
        }
        this.fonts.clear();
        for (const tag of this.scripts) {
            try { tag.remove(); } catch (error) { errors.push(error); }
        }
        this.scripts.clear();
        for (const id of this.remoteIds) {
            const entry = remoteScripts.get(id);
            if (!entry || --entry.owners > 0) continue;
            remoteScripts.delete(id);
            try { entry.tag.remove(); } catch (error) { errors.push(error); }
            try { entry.releaseBaseUrl?.(); } catch (error) { errors.push(error); }
        }
        this.remoteIds.clear();
        if (errors.length) throw new AggregateError(errors, 'Failed to release project browser resources.');
    }
}
