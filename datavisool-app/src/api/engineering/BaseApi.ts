/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {IProjectAiMemory} from "./ProjectAiMemory.ts";
import type {ComponentDocumentInfo} from "@/shared/components/ComponentDocumentationTypes.ts";
/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {URLUtil} from "@datavisool/sdk";
import {IImageData} from "../../comps/builtin/base-image/BaseImageComponent.tsx";
import type {BackendRequestOptions, BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {getContext} from '@/visloom/index.ts';
import {IPage, IPageParam, IProject, IProjectInfoManager, IProjectMeta} from "@datavisool/sdk/types";
import {AbstractApi} from "./AbstractApi.ts";
import {createProject} from "./createProject.ts";
import ProjectUtil from "../../util/ProjectUtil.ts";
import ProjectDataCodecUtil from "../../util/ProjectDataCodecUtil.ts";

export class BaseApi extends AbstractApi {
    constructor(private readonly request: Pick<BackendRequestService, 'get' | 'post' | 'upload'>) { super(); }

    async createProject(project: IProjectInfoManager, options?: BackendRequestOptions): Promise<string | null> {
        return createProject(this.request, project, options);
    }

    async copyProject(id: string, options?: BackendRequestOptions): Promise<string | null> {
        return await this.request.get<string>(`/api/project/copy/${id}`, options);
    }

    async getProjectAiMemory(projectId: string): Promise<IProjectAiMemory | null> {
        const data = await this.request.get<IProjectAiMemory | null>(`/api/projectAiMemory/get/${projectId}`);
        return data || null;
    }

    async saveProjectAiMemory(memory: IProjectAiMemory): Promise<IProjectAiMemory | null> {
        const data = await this.request.post<IProjectAiMemory | null>('/api/projectAiMemory/save', memory);
        return data || null;
    }

    async deleteProject(id: string, options?: BackendRequestOptions): Promise<boolean | null> {
        return await this.request.get<boolean>(`/api/project/del/${id}`, options);
    }

    async getProjectData(id: string, options?: BackendRequestOptions): Promise<IProject | null> {
        const data = await this.request.get<{ id: string, name: string, dataJson: string } | null>(`/api/project/getProjectData/${id}`, options);
        if (data !== null) {
            const {id, name, dataJson} = data;
            const decoded = ProjectDataCodecUtil.decompressIfNeeded(dataJson);
            const projectData = ProjectUtil.deserializeProjectData(decoded);
            return {id, name, data: projectData};
        }
        return null;
    }

    async getProjectMeta(id: string, options?: BackendRequestOptions): Promise<IProjectMeta | null> {
        const data = await this.request.get<{ id: string, name: string, pid: string | null, dataJson: string } | null>(`/api/project/getProjectInfo/${id}`, options);
        if (data !== null) {
            const {id, name, pid, dataJson} = data;
            const decoded = ProjectDataCodecUtil.decompressIfNeeded(dataJson);
            const projectData = ProjectUtil.deserializeProjectData(decoded);
            return {id, name, pid, data: projectData};
        }
        return null;
    }

    /**
     * 获取项目分页列表
     */
    public async getProjectInfoPageList(pageParam: IPageParam, options?: BackendRequestOptions): Promise<IPage<IProjectInfoManager>> {
        const data = await this.request.post<IPage<IProjectInfoManager>>('/api/project/pageList', pageParam, options);
        return data || {records: [], total: 0, current: 1, size: 10};
    }

    public async updateProject(data: IProjectInfoManager, options?: BackendRequestOptions): Promise<boolean | null> {
        return await this.request.post<boolean>('/api/project/update', data, options);
    }

    async getImageSourceList(): Promise<IImageData[]> {
        const data = await this.request.get<IImageData[]>(`/api/image/getUserUploadedImageList`);
        return data || [];
    }

    public async delImageSource(imageId: string): Promise<boolean | null> {
        return await this.request.get<boolean>(`/api/image/del/${imageId}`);
    }

    public async getVideoSourceList(name?: string): Promise<any[]> {
        const records: any[] = [];
        let current = 1;
        const size = 100;
        while (true) {
            const data = await this.request.post<IPage<any>>(`/api/video/page`, {
                current, size, searchValue: name?.trim()
            });
            const page = data?.records || [];
            records.push(...page);
            if (!data || page.length < size || records.length >= data.total) break;
            current++;
        }
        return records;
    }

    public async delVideoSource(videoId: string): Promise<boolean | null> {
        return await this.request.get<boolean>(`/api/video/delete/${videoId}`);
    }

    public async uploadCover(file: File): Promise<boolean | null> {
        const {id} = URLUtil.parseUrlParams();
        const formData = new FormData();
        formData.append('file', file);
        formData.append('id', id);
        return await this.request.upload<boolean>('/api/project/cover', formData);
    }

    /**
     * 获取远程组件列表
     */
    public async getAllRemoteComponents(options?: BackendRequestOptions): Promise<{ id: string, url: string, documentInfo?: ComponentDocumentInfo }[]> {
        const data = await this.request.get<{ id: string, url: string, documentInfo?: ComponentDocumentInfo }[]>('/api/remote/component/list', options);
        return data || [];
    }

    public async uploadRemoteComponent(file: File, id?: string, options?: BackendRequestOptions): Promise<boolean | null> {
        const formData = new FormData();
        formData.append('componentFile', file);
        id && formData.append('id', id);
        return await this.request.upload<boolean>('/api/remote/component/upload', formData, {
            ...options,
            loadingText: '正在上传服务器组件...'
        });
    }

    public async createTemplate(template: FormData): Promise<boolean | null> {
        return await this.request.upload<boolean>('/api/template/create', template);
    }

    public async getTemplateList(name?: string): Promise<{ id: string, name: string }[]> {
        return (await this.request.post<{ id: string, name: string }[]>('/api/template/getAllTemplate', {name})) ?? [];
    }

    public async getTemplate(id: string): Promise<any> {
        return await this.request.get<any>(`/api/template/getTemplate/${id}`);
    }

    public async deleteTemplate(ids: string[]): Promise<boolean | null> {
        return await this.request.post<boolean>(`/api/template/batchDel`, ids);
    }

    public async createSubProject(subProject: any): Promise<string | null> {
        return await this.request.post<string>('/api/project/createSubProject', subProject);
    }

    public async getSubProjectList(id: string, options?: BackendRequestOptions): Promise<{ id: string, name: string }[]> {
        const data = await this.request.get<{ id: string, name: string }[]>(`/api/project/getSubProjectList/${id}`, options);
        return data || [];
    }

    public async deleteSubProject(pid: string, subId: string): Promise<boolean | null> {
        return await this.request.post<boolean>(`/api/project/deleteSubProject/${pid}/${subId}`, {});
    }

}

export function getBaseApi(): BaseApi {
    return new BaseApi(getContext().get('backendRequest'));
}
