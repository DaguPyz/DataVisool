/* Licensed under the DataVisool License. */
import type {EditorAiEditingSession, EditorCanvasService} from '@datavisool/sdk/plugin/contracts/editorCanvas';

interface ReviewEntry {
    controller: AbortController;
    id: string;
    turn?: string;
    ready: Promise<EditorAiEditingSession>;
}

/** A detached editor belongs to one project page and conversation, across multiple runs. */
export class ReviewSessions {
    private readonly entries = new Map<string, ReviewEntry>();
    constructor(private readonly canvas: EditorCanvasService) {}
    get(thread: string) {
        const entry = this.entries.get(thread);
        if (entry) return entry;
        const workspace = this.canvas.readAiWorkspace();
        if (!workspace) throw new Error('当前项目未打开');
        const controller = new AbortController();
        const ready = this.canvas.prepareAiEditing(workspace.scope, controller.signal).then(session => {
            if (controller.signal.aborted || !session.isActive()) {
                session.dispose();
                throw new DOMException('工作空间已切换', 'AbortError');
            }
            session.beginReview();
            return session;
        }).catch(error => {
            if (this.entries.get(thread)?.controller === controller) this.entries.delete(thread);
            throw error;
        });
        const created: ReviewEntry = {id: crypto.randomUUID(), controller, ready};
        this.entries.set(thread, created);
        return created;
    }
    async bind(thread: string, turn: string, scope: Record<string, unknown>) {
        const entry = this.entries.get(thread);
        if (!entry || entry.id !== scope.reviewId) throw new Error('原草稿已关闭，请重新读取画布后再提交');
        const session = await entry.ready;
        if (entry.turn !== turn) {
            if (!Array.isArray(scope.targetIds)) throw new Error('缺少任务选区');
            session.bindReview(Number(scope.draftRevision), scope.targetIds.map(String), scope.permission === 'read');
            entry.turn = turn;
        }
        return session;
    }
    close(thread: string) {
        const entry = this.entries.get(thread);
        if (!entry) return;
        this.entries.delete(thread);
        entry.controller.abort();
        void entry.ready.then(session => session.dispose(), () => {});
    }
    clear() { this.entries.forEach((_, key) => this.close(key)); }
}
