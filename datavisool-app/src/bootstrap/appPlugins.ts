/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createAccessDeniedPlugin} from '@/plugins/access-denied/accessDeniedPlugin.tsx';
import {createAgentToolsPlugin} from '@/plugins/agent-tools/agentToolsPlugin.ts';
import {createAiModelManagementPlugin} from '@/plugins/ai-model-management/aiModelManagementPlugin.tsx';
import {createApiManagementPlugin} from '@/plugins/api-management/apiManagementPlugin.tsx';
import {createBackendRequestPlugin} from '@/plugins/backend-request/backendRequestPlugin.ts';
import {createAntdBaseAreaPlugin} from '@/plugins/components/antd-base-area/plugin.ts';
import {createAntdPercentAreaPlugin} from '@/plugins/components/antd-percent-area/plugin.ts';
import {createAntdStackAreaPlugin} from '@/plugins/components/antd-stack-area/plugin.ts';
import {createAntdBaseBarPlugin} from '@/plugins/components/antd-base-bar/plugin.ts';
import {createAntdGroupBarPlugin} from '@/plugins/components/antd-group-bar/plugin.ts';
import {createAntdPercentBarPlugin} from '@/plugins/components/antd-percent-bar/plugin.ts';
import {createAntdRangeBarPlugin} from '@/plugins/components/antd-range-bar/plugin.ts';
import {createAntdStackBarPlugin} from '@/plugins/components/antd-stack-bar/plugin.ts';
import {createAntdBaseColumnPlugin} from '@/plugins/components/antd-base-column/plugin.ts';
import {createAntdGroupColumnPlugin} from '@/plugins/components/antd-group-column/plugin.ts';
import {createAntdPercentColumnPlugin} from '@/plugins/components/antd-percent-column/plugin.ts';
import {createAntdRangeColumnPlugin} from '@/plugins/components/antd-range-column/plugin.ts';
import {createAntdStackColumnPlugin} from '@/plugins/components/antd-stack-column/plugin.ts';
import {createG2PlotCustomPlugin} from '@/plugins/components/g2plot-custom/plugin.ts';
import {createEChartsPlugin} from '@/plugins/components/echarts/plugin.ts';
import {createUniversalCodePlugin} from '@/plugins/components/universal-code/plugin.ts';
import {createAMapPlugin} from '@/plugins/components/a-map/plugin.ts';
import {createMapLibreGisPlugin} from '@/plugins/components/maplibre-gis/plugin.ts';
import {createAntdGaugePlugin} from '@/plugins/components/antd-gauge/plugin.ts';
import {createAntdBaseLinePlugin} from '@/plugins/components/antd-base-line/plugin.ts';
import {createAntdMultiLinePlugin} from '@/plugins/components/antd-multi-line/plugin.ts';
import {createAntdStepLinePlugin} from '@/plugins/components/antd-step-line/plugin.ts';
import {createAntdLiquidPlugin} from '@/plugins/components/antd-liquid/plugin.ts';
import {createAntdPiePlugin} from '@/plugins/components/antd-pie/plugin.ts';
import {createAntdRadarPlugin} from '@/plugins/components/antd-radar/plugin.ts';
import {createAntdBaseRadialBarPlugin} from '@/plugins/components/antd-base-radial-bar/plugin.ts';
import {createAntdRingProgressPlugin} from '@/plugins/components/antd-ring-progress/plugin.ts';
import {createAntdBaseRosePlugin} from '@/plugins/components/antd-base-rose/plugin.ts';
import {createAntdGroupRosePlugin} from '@/plugins/components/antd-group-rose/plugin.ts';
import {createAntdStackRosePlugin} from '@/plugins/components/antd-stack-rose/plugin.ts';
import {createAntdScatterBubblePlugin} from '@/plugins/components/antd-scatter-bubble/plugin.ts';
import {createAntdScatterPointPlugin} from '@/plugins/components/antd-scatter-point/plugin.ts';
import {createAntdWordCloudPlugin} from '@/plugins/components/antd-word-cloud/plugin.ts';
import {createBaseButtonPlugin} from '@/plugins/components/base-button/plugin.ts';
import {createBaseColorBlockPlugin} from '@/plugins/components/base-color-block/plugin.ts';
import {createThreeModelPlugin} from '@/plugins/components/3d-model/plugin.ts';
import {createBaseIframePlugin} from '@/plugins/components/base-iframe/plugin.ts';
import {createBaseImagePlugin} from '@/plugins/components/base-image/plugin.ts';
import {createBaseInputPlugin} from '@/plugins/components/base-input/plugin.ts';
import {createBaseSelectPlugin} from '@/plugins/components/base-select/plugin.ts';
import {createBaseSwitchPlugin} from '@/plugins/components/base-switch/plugin.ts';
import {createBaseTabPlugin} from '@/plugins/components/base-tab/plugin.ts';
import {createBaseTablePlugin} from '@/plugins/components/base-table/plugin.ts';
import {createBaseTextPlugin} from '@/plugins/components/base-text/plugin.ts';
import {createBaseVideoPlugin} from '@/plugins/components/base-video/plugin.ts';
import {createCarouselPlugin} from '@/plugins/components/carousel/plugin.ts';
import {createDateTimePlugin} from '@/plugins/components/date-time/plugin.ts';
import {createDateTimePickerPlugin} from '@/plugins/components/date-time-picker/plugin.ts';
import {createDigitalFlipperPlugin} from '@/plugins/components/digital-flipper/plugin.ts';
import {createFlvPlayerPlugin} from '@/plugins/components/flv-player/plugin.ts';
import {createFourAngleGlowBorderPlugin} from '@/plugins/components/four-angle-glow-border/plugin.ts';
import {createHlsPlayerPlugin} from '@/plugins/components/hls-player/plugin.ts';
import {createTextScrollerPlugin} from '@/plugins/components/text-scroller/plugin.ts';
import {createConsolePlugin} from '@/plugins/console/consolePlugin.tsx';
import {createDatabasePlugin} from '@/plugins/database/databasePlugin.tsx';
import {createDataSourcePlugin} from '@/plugins/data-source/dataSourcePlugin.tsx';
import {createDesignerRuntimePlugin} from '@/plugins/designer-runtime/designerRuntimePlugin.ts';
import {createDesignerModelPlugin} from '@/plugins/designer-model/designerModelPlugin.ts';
import {createDesignerSessionPlugin} from '@/plugins/designer-session/designerSessionPlugin.ts';
import {createBlueprintRuntimePlugin} from '@/plugins/blueprint-runtime/blueprintRuntimePlugin.ts';
import {createGroupLayerPlugin} from '@/plugins/group-layer/groupLayerPlugin.ts';
import {createLoopContainerPlugin} from '@/plugins/loop-container/loopContainerPlugin.ts';
import {createScreenReferencePlugin} from '@/plugins/screen-reference/screenReferencePlugin.ts';
import {createScreenFitPlugin} from '@/plugins/screen-fit/screenFitPlugin.ts';
import {createProjectLoadingPlugin} from '@/plugins/project-loading/projectLoadingPlugin.ts';
import {createEditProjectLoaderPlugin} from '@/plugins/edit-project-loader/editProjectLoaderPlugin.ts';
import {createPreviewProjectLoaderPlugin} from '@/plugins/preview-project-loader/previewProjectLoaderPlugin.ts';
import {createReleaseProjectLoaderPlugin} from '@/plugins/release-project-loader/releaseProjectLoaderPlugin.ts';
import {createEditorCanvasPlugin} from '@/plugins/editor-canvas/editorCanvasPlugin.tsx';
import {createEditorCanvasRepairPlugin} from '@/plugins/editor-canvas-repair/editorCanvasRepairPlugin.ts';
import {createEditorCanvasSettingsPlugin} from '@/plugins/editor-canvas-settings/editorCanvasSettingsPlugin.tsx';
import {createEditorThemeSettingsPlugin} from '@/plugins/editor-theme-settings/editorThemeSettingsPlugin.tsx';
import {createEditorGlobalFilterPlugin} from '@/plugins/editor-global-filter/editorGlobalFilterPlugin.tsx';
import {createEditorHistoryPlugin} from '@/plugins/editor-history/editorHistoryPlugin.ts';
import {createEditorProjectIdentityPlugin} from '@/plugins/editor-project-identity/editorProjectIdentityPlugin.ts';
import {createEditorToolbarPlugin} from '@/plugins/editor-toolbar/editorToolbarPlugin.ts';
import {createEditorProjectActionsPlugin} from '@/plugins/editor-project-actions/editorProjectActionsPlugin.ts';
import {createEditorDockPlugin} from '@/plugins/editor-dock/editorDockPlugin.ts';
import {createEditorEditControlsPlugin} from '@/plugins/editor-edit-controls/editorEditControlsPlugin.tsx';
import {createEditorZoomControlsPlugin} from '@/plugins/editor-zoom-controls/editorZoomControlsPlugin.tsx';
import {createEditorProjectStatusPlugin} from '@/plugins/editor-project-status/editorProjectStatusPlugin.ts';
import {createEditorLayoutPlugin} from '@/plugins/editor-layout/editorLayoutPlugin.tsx';
import {createEditorFloatingLayoutPlugin} from '@/plugins/editor-floating-layout/editorFloatingLayoutPlugin.ts';
import {createEditorProjectPlugin} from '@/plugins/editor-project/editorProjectPlugin.ts';
import {createEditorProjectSavePlugin} from '@/plugins/editor-project-save/editorProjectSavePlugin.ts';
import {createEditorProjectAutoSavePlugin} from '@/plugins/editor-project-auto-save/editorProjectAutoSavePlugin.ts';
import {createEditorProjectCoverPlugin} from '@/plugins/editor-project-cover/editorProjectCoverPlugin.ts';
import {createEditorProjectReleasePlugin} from '@/plugins/editor-project-release/editorProjectReleasePlugin.tsx';
import {createEditorProjectImportPlugin} from '@/plugins/editor-project-import/editorProjectImportPlugin.ts';
import {createEditorProjectExportPlugin} from '@/plugins/editor-project-export/editorProjectExportPlugin.ts';
import {createDataVisoolEditorPlugin} from '@/plugins/datavisool-editor/dataVisoolEditorPlugin.tsx';
import {createDocsPlugin} from '@/plugins/docs/docsPlugin.tsx';
import {createDynamicScriptPlugin} from '@/plugins/dynamic-script/dynamicScriptPlugin.tsx';
import {createErrorUiPlugin} from '@/plugins/error-ui/errorUiPlugin.ts';
import {createFontManagementPlugin} from '@/plugins/font-management/fontManagementPlugin.tsx';
import {createGlobalMessagePlugin} from '@/plugins/global-message/globalMessagePlugin.tsx';
import {createContextMenuPlugin} from '@/plugins/context-menu/contextMenuPlugin.tsx';
import {createGlobalModalPlugin} from '@/plugins/global-modal/globalModalPlugin.tsx';
import {createHelpPlugin} from '@/plugins/help/helpPlugin.tsx';
import {createHomeLayoutPlugin} from '@/plugins/home-layout/homeLayoutPlugin.ts';
import {createI18nPlugin} from '@/plugins/i18n/i18nPlugin.ts';
import {createLayoutDispatcherPlugin} from '@/plugins/layout-dispatcher/layoutDispatcherPlugin.ts';
import {createLoginPlugin} from '@/plugins/login/loginPlugin.tsx';
import {createModelResourcePlugin} from '@/plugins/model-resource/modelResourcePlugin.tsx';
import {createNavigationPlugin} from '@/plugins/navigation/navigationPlugin.tsx';
import {createNotFoundPlugin} from '@/plugins/not-found/notFoundPlugin.tsx';
import {createProjectCreationPlugin} from '@/plugins/project-creation/projectCreationPlugin.tsx';
import {createProjectListPlugin} from '@/plugins/project-list/projectListPlugin.tsx';
import {createProjectPreviewPlugin} from '@/plugins/project-preview/projectPreviewPlugin.tsx';
import {createProjectSettingPlugin} from '@/plugins/project-setting/projectSettingPlugin.tsx';
import {createReleaseAccessPlugin} from '@/plugins/release-access/releaseAccessPlugin.tsx';
import {createReleaseManagementPlugin} from '@/plugins/release-management/releaseManagementPlugin.tsx';
import {createRemoteComponentPlugin} from '@/plugins/remote-component/remoteComponentPlugin.tsx';
import {createRouterPlugin} from '@/plugins/router/routerPlugin.tsx';
import {createPrivateAssetAccessPlugin} from '@/plugins/private-asset-access/privateAssetAccessPlugin.ts';
import {createSessionPlugin} from '@/plugins/session/sessionPlugin.ts';
import {createSettingsPlugin} from '@/plugins/settings/settingsPlugin.tsx';
import {createSettingsAccountPlugin} from '@/plugins/settings-account/settingsAccountPlugin.tsx';
import {createSettingsGeneralPlugin} from '@/plugins/settings-general/settingsGeneralPlugin.tsx';
import {createSettingsBrandPlugin} from '@/plugins/settings-brand/settingsBrandPlugin.tsx';
import {createSettingsAboutPlugin} from '@/plugins/settings-about/settingsAboutPlugin.tsx';
import {createUiPlugin} from '@/plugins/ui/uiPlugin.tsx';
import {createUserManagementPlugin} from '@/plugins/user-management/userManagementPlugin.tsx';
import {createVideoResourcePlugin} from '@/plugins/video-resource/videoResourcePlugin.tsx';
import {createWebUpdatePlugin} from '@/plugins/web-update/webUpdatePlugin.tsx';
import {createWorkbenchAccountPlugin} from '@/plugins/workbench-account/workbenchAccountPlugin.tsx';
import {createWorkbenchLogoPlugin} from '@/plugins/workbench-logo/workbenchLogoPlugin.tsx';
import {createWorkbenchRoutePlugin} from '@/plugins/workbench-route/workbenchRoutePlugin.tsx';
import {createEditorComponentLibraryPlugin} from '@/plugins/editor-component-library/editorComponentLibraryPlugin.tsx';
import {createEditorResourceLibraryPlugin} from '@/plugins/editor-resource-library/editorResourceLibraryPlugin.tsx';
import {createEditorLayersPlugin} from '@/plugins/editor-layers/editorLayersPlugin.tsx';
import {createEditorTemplateLibraryPlugin} from '@/plugins/editor-template-library/editorTemplateLibraryPlugin.tsx';
import {createEditorVariablesPlugin} from '@/plugins/editor-variables/editorVariablesPlugin.tsx';
import {createEditorSubprojectsPlugin} from '@/plugins/editor-subprojects/editorSubprojectsPlugin.tsx';
import {createEditorBlueprintLayoutPlugin} from '@/plugins/editor-blueprint-layout/editorBlueprintLayoutPlugin.ts';
import {createEditorBlueprintPlugin} from '@/plugins/editor-blueprint/editorBlueprintPlugin.tsx';
import {createEditorBlueprintPageTitlePlugin} from '@/plugins/editor-blueprint-page-title/blueprintPageTitlePlugin.ts';
import {createEditorBlueprintNodeLibraryPlugin} from '@/plugins/editor-blueprint-node-library/blueprintNodeLibraryPlugin.ts';
import {createEditorBlueprintActionsPlugin} from '@/plugins/editor-blueprint-actions/blueprintActionsPlugin.ts';
import {createEditorBlueprintPageTabsPlugin} from '@/plugins/editor-blueprint-page-tabs/blueprintPageTabsPlugin.tsx';
import {createEditorBlueprintZoomControlsPlugin} from '@/plugins/editor-blueprint-zoom-controls/blueprintZoomControlsPlugin.ts';
import {createBlueprintGlobalNodePlugin} from '@/plugins/blueprint-node-global/blueprintGlobalNodePlugin.ts';
import {createBlueprintConditionNodePlugin} from '@/plugins/blueprint-node-condition/blueprintConditionNodePlugin.ts';
import {createBlueprintLogicalProcessNodePlugin} from '@/plugins/blueprint-node-logical-process/blueprintLogicalProcessNodePlugin.ts';
import {createBlueprintVisibleNodePlugin} from '@/plugins/blueprint-node-visible/blueprintVisibleNodePlugin.ts';
import {createBlueprintWebSocketNodePlugin} from '@/plugins/blueprint-node-websocket/blueprintWebSocketNodePlugin.ts';
import {createBlueprintMqttNodePlugin} from '@/plugins/blueprint-node-mqtt/blueprintMqttNodePlugin.ts';
import {createBlueprintTimerNodePlugin} from '@/plugins/blueprint-node-timer/blueprintTimerNodePlugin.ts';
import {createBlueprintPopupBoxNodePlugin} from '@/plugins/blueprint-node-popup-box/blueprintPopupBoxNodePlugin.ts';
import {createEditorInspectorPlugin} from '@/plugins/editor-inspector/editorInspectorPlugin.tsx';
import {createEditorShortcutsPlugin} from '@/plugins/editor-shortcuts/editorShortcutsPlugin.tsx';
import {createEditorAiPlugin} from '@/plugins/editor-ai/editorAiPlugin.tsx';
import {createPluginManagementPlugin} from '@/plugins/plugin-management/pluginManagementPlugin.tsx';
import {createAppPluginLoaderPlugin} from '@/plugins/app-plugin-loader/appPluginLoaderPlugin.ts';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {PluginRegistrationHost} from '@datavisool/sdk/plugin/contracts/appPluginLoader';
import type {LocaleCode} from '@datavisool/sdk/plugin/contracts/i18n';
import type {LayoutPreferences} from '@datavisool/sdk/plugin/contracts/layout';
import {editorLayoutInterfaceVersion} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {blueprintLayoutInterfaceVersion} from '@datavisool/sdk/plugin/contracts/editorBlueprintLayout';
import {workbenchLayoutInterfaceVersion} from '@datavisool/sdk/plugin/contracts/workbenchLayout';

/** Select the built-in plugins for this application. */
export function createAppPlugins(
    host: PluginRegistrationHost, layouts: LayoutPreferences = {}, onInitialLocale?: (locale: LocaleCode) => void,
): readonly Plugin[] {
    const homePage = 'console';
    const homePath = `/home/${homePage}`;
    const loginPath = '/login';
    return [
        createErrorUiPlugin(),
        createI18nPlugin({onInitialLocale}),
        createRouterPlugin({homePath, errorPath: '/error'}),
        createAccessDeniedPlugin({homePath}),
        createNotFoundPlugin({homePath}),
        createUiPlugin({homePath}),
        createGlobalMessagePlugin(),
        createContextMenuPlugin(),
        createGlobalModalPlugin(),
        createDocsPlugin({workbenchPath: homePath}),
        createSessionPlugin(),
        createBackendRequestPlugin({loginPath}),
        createPrivateAssetAccessPlugin(),
        createAppPluginLoaderPlugin(host),
        createPluginManagementPlugin(),
        createLoginPlugin({successPath: homePath}),
        createLayoutDispatcherPlugin({
            layouts,
            scenes: {
                workbench: {
                    interfaceVersion: workbenchLayoutInterfaceVersion,
                    fallback: {layoutId: 'workbench.classic', pluginId: 'home-layout'},
                },
                editor: {
                    interfaceVersion: editorLayoutInterfaceVersion,
                    fallback: {layoutId: 'editor.floating', pluginId: 'editor-floating-layout'},
                },
                blueprint: {
                    interfaceVersion: blueprintLayoutInterfaceVersion,
                    fallback: {layoutId: 'blueprint.workspace', pluginId: 'editor-blueprint-layout'},
                },
            },
        }),
        createHomeLayoutPlugin(),
        createEditorLayoutPlugin(),
        createEditorFloatingLayoutPlugin(),
        createNavigationPlugin(),
        createWorkbenchRoutePlugin({homePage, loginPath}),
        createWorkbenchLogoPlugin(),
        createWorkbenchAccountPlugin({loginPath}),
        createWebUpdatePlugin(),
        createProjectCreationPlugin(),
        createConsolePlugin(),
        createProjectListPlugin(),
        createSettingsPlugin(),
        createSettingsAccountPlugin(),
        createSettingsGeneralPlugin(),
        createSettingsBrandPlugin(),
        createSettingsAboutPlugin(),
        createHelpPlugin(),
        createDynamicScriptPlugin(),
        createProjectSettingPlugin(),
        createDatabasePlugin(),
        createApiManagementPlugin(),
        createFontManagementPlugin(),
        createVideoResourcePlugin(),
        createModelResourcePlugin(),
        createRemoteComponentPlugin(),
        createReleaseManagementPlugin(),
        createAiModelManagementPlugin(),
        createAgentToolsPlugin(),
        createUserManagementPlugin(),
        createBlueprintRuntimePlugin(),
        createDataSourcePlugin(),
        createDesignerRuntimePlugin(),
        createDesignerModelPlugin(),
        createDesignerSessionPlugin(),
        createGroupLayerPlugin(),
        createBaseButtonPlugin(),
        createBaseColorBlockPlugin(),
        createThreeModelPlugin(),
        createBaseIframePlugin(),
        createBaseImagePlugin(),
        createBaseInputPlugin(),
        createBaseSelectPlugin(),
        createBaseSwitchPlugin(),
        createBaseTabPlugin(),
        createBaseTablePlugin(),
        createBaseTextPlugin(),
        createBaseVideoPlugin(),
        createCarouselPlugin(),
        createDateTimePlugin(),
        createDateTimePickerPlugin(),
        createDigitalFlipperPlugin(),
        createFlvPlayerPlugin(),
        createFourAngleGlowBorderPlugin(),
        createHlsPlayerPlugin(),
        createTextScrollerPlugin(),
        createAntdBaseAreaPlugin(),
        createAntdPercentAreaPlugin(),
        createAntdStackAreaPlugin(),
        createAntdBaseBarPlugin(),
        createAntdGroupBarPlugin(),
        createAntdPercentBarPlugin(),
        createAntdRangeBarPlugin(),
        createAntdStackBarPlugin(),
        createAntdBaseColumnPlugin(),
        createAntdGroupColumnPlugin(),
        createAntdPercentColumnPlugin(),
        createAntdRangeColumnPlugin(),
        createAntdStackColumnPlugin(),
        createG2PlotCustomPlugin(),
        createEChartsPlugin(),
        createUniversalCodePlugin(),
        createAMapPlugin(),
        createMapLibreGisPlugin(),
        createAntdGaugePlugin(),
        createAntdBaseLinePlugin(),
        createAntdMultiLinePlugin(),
        createAntdStepLinePlugin(),
        createAntdLiquidPlugin(),
        createAntdPiePlugin(),
        createAntdRadarPlugin(),
        createAntdBaseRadialBarPlugin(),
        createAntdRingProgressPlugin(),
        createAntdBaseRosePlugin(),
        createAntdGroupRosePlugin(),
        createAntdStackRosePlugin(),
        createAntdScatterBubblePlugin(),
        createAntdScatterPointPlugin(),
        createAntdWordCloudPlugin(),
        createLoopContainerPlugin(),
        createScreenReferencePlugin(),
        createProjectLoadingPlugin(),
        createEditProjectLoaderPlugin(),
        createPreviewProjectLoaderPlugin(),
        createReleaseProjectLoaderPlugin(),
        createScreenFitPlugin(),
        createProjectPreviewPlugin(),
        createReleaseAccessPlugin(),
        createEditorProjectPlugin(),
        createEditorProjectSavePlugin(),
        createEditorProjectAutoSavePlugin(),
        createEditorProjectCoverPlugin(),
        createEditorProjectReleasePlugin(),
        createEditorProjectImportPlugin(),
        createEditorProjectExportPlugin(),
        createDataVisoolEditorPlugin(),
        createEditorProjectIdentityPlugin(),
        createEditorToolbarPlugin(),
        createEditorProjectActionsPlugin(),
        createEditorDockPlugin(),
        createEditorEditControlsPlugin(),
        createEditorZoomControlsPlugin(),
        createEditorProjectStatusPlugin(),
        createEditorHistoryPlugin(),
        createEditorCanvasPlugin(),
        createEditorCanvasRepairPlugin(),
        createEditorCanvasSettingsPlugin(),
        createEditorThemeSettingsPlugin(),
        createEditorGlobalFilterPlugin(),
        createEditorComponentLibraryPlugin(),
        createEditorResourceLibraryPlugin(),
        createEditorLayersPlugin(),
        createEditorTemplateLibraryPlugin(),
        createEditorVariablesPlugin(),
        createEditorSubprojectsPlugin(),
        createEditorBlueprintLayoutPlugin(),
        createEditorBlueprintPlugin(),
        createEditorBlueprintPageTitlePlugin(),
        createEditorBlueprintNodeLibraryPlugin(),
        createEditorBlueprintActionsPlugin(),
        createEditorBlueprintPageTabsPlugin(),
        createEditorBlueprintZoomControlsPlugin(),
        createBlueprintGlobalNodePlugin(),
        createBlueprintConditionNodePlugin(),
        createBlueprintLogicalProcessNodePlugin(),
        createBlueprintVisibleNodePlugin(),
        createBlueprintWebSocketNodePlugin(),
        createBlueprintMqttNodePlugin(),
        createBlueprintTimerNodePlugin(),
        createBlueprintPopupBoxNodePlugin(),
        createEditorInspectorPlugin(),
        createEditorShortcutsPlugin(),
        createEditorAiPlugin(),
    ];
}
