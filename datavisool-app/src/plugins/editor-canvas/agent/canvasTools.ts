/* Licensed under the DataVisool License. */
import type {AgentFrontendTool, AgentToolPresentation, AgentToolSession} from '@datavisool/sdk/plugin/contracts/agent';
import type {AgentCanvasInteraction, EditorAiEditingSession, EditorCanvasService} from '@datavisool/sdk/plugin/contracts/editorCanvas';
import type {DesignerCatalogAccess} from '@datavisool/sdk/plugin/contracts/designerCatalog';
import type {GlobalModalService} from '@datavisool/sdk/plugin/contracts/globalModal';
import type {createCanvasActions} from './canvasActions.ts';
import {runGetCurrentCanvasSelectionTool} from '../agentSelection.ts';

export interface CanvasToolContext {
    session: EditorAiEditingSession;
    ownerKey: string;
    terminal: AgentCanvasInteraction;
}
type CanvasActions = ReturnType<typeof createCanvasActions>;

export function createCanvasTools(catalog: DesignerCatalogAccess, modal: GlobalModalService) {
    // Only canvas implementations can turn a per-call read view back into an editing session.
    const contexts = new WeakMap<AgentToolSession, CanvasToolContext>();
    const createSession: EditorCanvasService['createAgentToolSession'] = (session, ownerKey, terminal) => {
        const view: AgentToolSession = Object.freeze({
            readCanvas: session.readCanvas,
            readSelection: session.readSelection,
            readComponents: session.readComponents,
            readReview() {
                const review = session.readReview();
                return review && {revision: review.revision, changes: review.changes, conflicted: review.conflicted};
            },
        });
        contexts.set(view, {session, ownerKey, terminal});
        return view;
    };
    let actions: CanvasActions | undefined;
    const action = (name: string, key: keyof CanvasActions, presentation: AgentToolPresentation,
                    mode: 'read' | 'edit' | 'confirm' | 'select' = 'read'): AgentFrontendTool => ({
        name, permission: mode === 'edit' || mode === 'confirm' ? 'write' : 'read',
        presentation, description: presentation.detail, exclusive: mode === 'select', mutatesCanvas: mode === 'edit',
        executor: 'frontend', parameters: {type: 'object'}, serverDefined: true,
        async execute(input, view, signal) {
            const context = contexts.get(view);
            if (!context) throw new Error('画布工具未绑定当前会话');
            await catalog.assertComponentDocumentVersions(input);
            const {createCanvasActions} = await import('./canvasActions.ts');
            signal.throwIfAborted();
            if (!context.session.isActive()) throw new Error('画布会话已失效');
            actions ??= createCanvasActions(modal);
            return actions[key](input, context, signal);
        },
    });
    const tools: AgentFrontendTool[] = [
        {
            name: 'get_current_canvas_selection', executor: 'frontend', permission: 'read', serverDefined: true,
            description: '获取本回合已锁定的画布选区及组件实例信息',
            presentation: {title: '读取当前选区', detail: '读取本轮提交的组件选区', subject: '当前选区'},
            parameters: {type: 'object', properties: {}, additionalProperties: false},
            execute: (_, session) => runGetCurrentCanvasSelectionTool(session),
        },
        {
            name: 'inspect_canvas_changes', executor: 'frontend', permission: 'read',
            description: '列出本会话完整草稿的待应用变更、版本和画布冲突。不会应用或保存。',
            presentation: {title: '检查草稿变更', detail: '核对待确认的变更和冲突', subject: '草稿变更'},
            parameters: {type: 'object', properties: {}, additionalProperties: false},
            execute(_, session) {
                const review = session.readReview();
                if (!review) throw new Error('请先打开当前项目的画布审查');
                return {revision: review.revision, changes: review.changes, conflicted: review.conflicted};
            },
        },
        action('inspect_current_page', 'inspectPage', {title: '读取当前页面', detail: '了解画布结构和现有内容', subject: '组件实时快照'}),
        action('get_component_snapshots', 'snapshots', {title: '读取组件快照', detail: '确认目标组件的当前状态', subject: '组件实时快照'}),
        action('get_project_snapshot', 'project', {title: '读取项目快照', detail: '了解画布中的组件与当前配置', subject: '项目快照'}),
        action('get_current_canvas_revision', 'revision', {title: '读取画布版本', detail: '确认当前画布的最新状态', subject: '画布版本'}),
        action('create_canvas_components', 'create', {title: '创建画布组件', detail: '在草稿中添加组件', canvasOperation: 'createComponents'}, 'edit'),
        action('patch_canvas_components', 'patch', {title: '修改画布组件', detail: '校验目标快照后更新草稿', canvasOperation: 'patchComponents'}, 'edit'),
        action('delete_canvas_components', 'remove', {title: '删除画布组件', detail: '校验目标快照后从草稿移除组件', canvasOperation: 'patchComponents'}, 'edit'),
        action('render_draft', 'render', {title: '渲染画布草稿', detail: '渲染已校验的草稿文件', canvasOperation: 'draft'}, 'edit'),
        action('preview_draft', 'preview', {title: '预览完整草稿', detail: '合并所有分区供审查', canvasOperation: 'createComponents'}, 'edit'),
        action('discard_canvas_draft', 'discard', {title: '丢弃临时草稿', detail: '仅清理本轮未合并的草稿'}, 'edit'),
        // This tool itself asks for risk-specific confirmation. It must not trigger a second generic approval.
        action('confirm_canvas_patch', 'confirm', {title: '确认画布修改', detail: '确认变更风险和修改范围'}, 'confirm'),
        action('request_component_selection', 'select', {title: '等待组件选择', detail: '需要选择本次使用的组件'}, 'select'),
    ];
    return {createSession, tools};
}
