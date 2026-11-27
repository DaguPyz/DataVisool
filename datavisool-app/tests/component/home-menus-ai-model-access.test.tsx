/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {createGlobalModalFixture} from './support/globalModalFixture.ts';
import {fixtureGlobalMessage, GlobalMessageFixture} from './support/globalMessageFixture.tsx';
import {cleanup, fireEvent, render, screen} from "@testing-library/react";
import {Suspense} from "react";
import {afterEach, beforeEach, describe, expect, test, vi} from "vitest";
import type {RouteLocation} from "@datavisool/sdk/plugin/contracts/router";
import {RoleType} from "@datavisool/sdk/plugin/contracts/session";
import {createAiModelManagementPlugin} from "@/plugins/ai-model-management/aiModelManagementPlugin.tsx";
import {createHomeLayoutPlugin} from "@/plugins/home-layout/homeLayoutPlugin.ts";
import {createLayoutDispatcherPlugin} from "@/plugins/layout-dispatcher/layoutDispatcherPlugin.ts";
import {createNavigationPlugin} from "@/plugins/navigation/navigationPlugin.tsx";
import {createNotFoundPlugin} from "@/plugins/not-found/notFoundPlugin.tsx";
import {createSettingsPlugin} from "@/plugins/settings/settingsPlugin.tsx";
import {createUserManagementPlugin} from "@/plugins/user-management/userManagementPlugin.tsx";
import {createWorkbenchAccountPlugin} from "@/plugins/workbench-account/workbenchAccountPlugin.tsx";
import {createWorkbenchRoutePlugin} from "@/plugins/workbench-route/workbenchRoutePlugin.tsx";
import {workbenchLayoutInterfaceVersion} from "@datavisool/sdk/plugin/contracts/workbenchLayout";
import type {Plugin} from "@datavisool/sdk/plugin";
import {Visloom} from "@/visloom/index.ts";
import {createI18nPlugin} from "@/plugins/i18n/i18nPlugin.ts";
import {useMemoryLocalStorage} from './support/localStorageFixture.ts';

useMemoryLocalStorage();

const mocks = vi.hoisted(() => ({navigate: vi.fn(async () => {})}));
vi.mock("@datavisool/ui", () => ({
    globalMessage: {},
    Menu: ({items, onClick}: any) => (
        <nav>{items.map((item: any) => (
            <button key={item.key} onClick={() => onClick({key: item.key})}>{item.label}</button>
        ))}</nav>
    ),
}));

const runtimes: Visloom[] = [];

async function renderMenus(role: RoleType) {
    const userInfo = {id: "2", name: "Tester", username: "tester", token: "fixture-token", roles: [role]};
    let location: RouteLocation | undefined;
    const services: Plugin = {
        id: "fixture-services",
        version: "0.1.0",
        requires: [],
        provides: ['backendRequest', 'globalMessage', 'globalModal', 'router', 'session'],
        activate(context) {
            context.provide('backendRequest', {get: async () => null, post: async () => null} as never);
            context.provide('globalMessage', fixtureGlobalMessage);
            context.provide('globalModal', createGlobalModalFixture());
            context.provide('router', {
                Link: () => null,
                registerRoutes: () => ({prepare() {}, dispose() {}}),
                createView: () => null,
                getLocation: () => location,
                pathFor: routeId => "/fixture/" + routeId,
                navigate: mocks.navigate,
            });
            context.provide('session', {
                getUserInfo: () => userInfo, setUserInfo() {}, removeUser() {},
            });
            context.onStop({withdraw() { location = undefined; }});
        },
    };
    const runtime = new Visloom();
    const dispatcher = createLayoutDispatcherPlugin({scenes: {workbench: {
        interfaceVersion: workbenchLayoutInterfaceVersion,
        fallback: {layoutId: 'workbench.classic', pluginId: 'home-layout'},
    }}});
    await runtime.start([services, createI18nPlugin(), dispatcher, createHomeLayoutPlugin(),
        createNotFoundPlugin({homePath: '/home/aiModel'}),
        createWorkbenchRoutePlugin({homePage: 'aiModel', loginPath: '/login'}),
        createNavigationPlugin(), createWorkbenchAccountPlugin({loginPath: '/login'}),
        createAiModelManagementPlugin(), createUserManagementPlugin(), createSettingsPlugin()]);
    runtimes.push(runtime);
    await runtime.get('layout').prepareStartup();
    runtime.get('i18n').setLocale('zh-CN');
    location = {key: "fixture", pathname: "/home/console", hash: "", search: "", matchedRouteIds: ["app:home-page"], params: {page: "console"}};
    const {Navigation} = runtime.get('navigation');
    render(<Suspense fallback={null}><Navigation/></Suspense>, {wrapper: GlobalMessageFixture});
}

describe("AI model menu access", () => {
    beforeEach(() => vi.clearAllMocks());
    afterEach(async () => {
        cleanup();
        for (const runtime of runtimes.splice(0)) await runtime.stop();
    });

    test.each([RoleType.USER, RoleType.ADMIN])("%s can open model management", async (role) => {
        await renderMenus(role);
        const modelMenu = await screen.findByRole("button", {name: "AI模型管理"});
        expect(screen.queryByRole("button", {name: "用户管理"})).not.toBeInTheDocument();
        expect(screen.queryByRole("button", {name: "设置", exact: true})).not.toBeInTheDocument();
        fireEvent.click(modelMenu);
        expect(mocks.navigate).toHaveBeenCalledWith("/home/aiModel");
    });

    test("system administrators still have model, user and settings menus", async () => {
        await renderMenus(RoleType.SYSTEM_ADMIN);
        expect(await screen.findByRole("button", {name: "AI模型管理"})).toBeInTheDocument();
        expect(screen.getByRole("button", {name: "用户管理"})).toBeInTheDocument();
        expect(screen.getByRole("button", {name: "设置", exact: true})).toBeInTheDocument();
    });
});
