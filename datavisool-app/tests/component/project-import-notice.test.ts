/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {createGlobalModalFixture} from './support/globalModalFixture.ts';
import {withServiceLookup} from './support/pluginContextFixture.ts';
import {beforeEach, describe, expect, it, vi} from "vitest";
import {createElement} from "react";
import {LocalizedText} from "@datavisool/ui/basic";
import {translateText} from "@/plugins/i18n/translate.ts";
import type {BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {createBackendRequestPlugin} from '@/plugins/backend-request/backendRequestPlugin.ts';
import {fixtureGlobalMessage} from './support/globalMessageFixture.tsx';

const {warning, success, error, request} = vi.hoisted(() => ({warning: vi.fn(() => "import-warning"), success: vi.fn(), error: vi.fn(), request: vi.fn()}));
vi.mock("axios", () => ({default: Object.assign(request, {isCancel: () => false})}));

import {showProjectImportSuccess} from '@/plugins/editor-project-import/ProjectImportResult.ts';

const globalModal = createGlobalModalFixture({warning});
const globalMessage = {...fixtureGlobalMessage, success, error};
let backendRequest: BackendRequestService;

function respond(code: number, msg: string, data: boolean | null) {
    request.mockResolvedValueOnce({status: 200, headers: {'content-type': 'application/json'},
        data: {text: async () => JSON.stringify({code, msg, data})}});
}

describe("project import notices", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        request.mockReset();
        createBackendRequestPlugin({loginPath: '/login'}).activate(withServiceLookup({
            globalMessage,
            session: {getUserInfo: () => ({id: 'fixture', token: 'test-token'})},
            provide: (_: string, service: BackendRequestService) => { backendRequest = service; },
            onDispose: () => {},
        }) as never);
    });

    it("shows the successful import's missing datasource notice before reload", async () => {
        const notice = "项目已导入，但项目包缺少 1 处公共 API 的配置，请重新选择数据源。";
        let importNotice = "";
        respond(200, notice, true);
        const result = await backendRequest.upload<boolean>('/api/import/importProject', new FormData(), {
            onSuccess: response => { if (response.msg !== "操作成功") importNotice = response.msg || ""; },
        });
        if (result === true) void showProjectImportSuccess(globalModal, globalMessage, importNotice);
        expect(warning).toHaveBeenCalledWith(expect.objectContaining({
            content: createElement(LocalizedText, {source: notice}), closable: false, maskClosable: false, keyboard: false,
        }));
        expect(success).not.toHaveBeenCalled();
    });

    it("shows missing asset locations in the import notice", () => {
        const notice = "项目已导入，但有 1 处本地资源未能关联到项目包，原地址已保留，请检查：项目 42：BaseImage（Logo）.style.localUrl。";
        void showProjectImportSuccess(globalModal, globalMessage, notice);
        expect(warning).toHaveBeenCalledWith(expect.objectContaining({content: createElement(LocalizedText, {source: notice})}));
        expect(success).not.toHaveBeenCalled();
    });

    it("does not report a failed import as success", async () => {
        const onSuccess = vi.fn();
        respond(500, '导入失败', null);
        expect(await backendRequest.upload('/api/import/importProject', new FormData(), {onSuccess})).toBeNull();
        expect(onSuccess).not.toHaveBeenCalled();
        expect(error).toHaveBeenCalledWith(createElement(LocalizedText, {source: "导入失败"}));
    });

    it("passes the import notice through the authenticated multipart request", async () => {
        const notice = "请重新选择数据源";
        respond(200, notice, true);
        const onSuccess = vi.fn();
        const result = await backendRequest.upload<boolean>("/api/import/importProject", new FormData(), {
            headers: {"Content-Type": "multipart/form-data"}, onSuccess,
        });
        expect(result).toBe(true);
        expect(onSuccess).toHaveBeenCalledWith(expect.objectContaining({msg: notice}));
        expect(request).toHaveBeenCalledWith(expect.objectContaining({
            url: "/api/import/importProject", headers: expect.objectContaining({authorization: "Bearer test-token"}),
        }));
    });

    it("shows the component name and conversion reason returned by the import endpoint", async () => {
        const message = "导入失败：组件「销售图表」无法转换：组件 chart.js 无法转换: 旧组件使用了 FetchUtil";
        respond(10001, message, null);
        const onSuccess = vi.fn();
        const result = await backendRequest.upload<boolean>("/api/import/importProject", new FormData(), {
            headers: {"Content-Type": "multipart/form-data"}, onSuccess,
        });
        expect(result).toBeNull();
        expect(error).toHaveBeenCalledWith(createElement(LocalizedText, {source: message}));
        expect(translateText('en-US', message)).toBe(
            'Import failed: could not convert component “销售图表”. 组件 chart.js 无法转换: 旧组件使用了 FetchUtil',
        );
        expect(onSuccess).not.toHaveBeenCalled();
        expect(success).not.toHaveBeenCalled();
    });

    it("translates every clause of an import warning and preserves the reported asset location", () => {
        const location = "项目 42：BaseImage（销售 $&）.style.localUrl";
        const notice = "项目已导入，但项目包缺少 3 处公共 API 和 2 处数据库的配置，已清空这些引用，请打开对应图层或全局变量重新选择数据源；"
            + "单项目包中有 1 处大屏引用无法安全映射，已清空，请在对应图层重新选择大屏；"
            + "有 1 处本地资源未能关联到项目包，原地址已保留，请检查：" + location + "。";
        expect(translateText("zh-CN", notice)).toBe(notice);
        expect(translateText("en-US", notice)).toContain("3 shared API and 2 database configurations");
        expect(translateText("en-US", notice)).toContain("1 screen reference in the single-project package");
        expect(translateText("en-US", notice)).toContain("1 local asset could not be linked");
        expect(translateText("en-US", notice)).toContain(location);
    });
});
