/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {EditorHistoryHandlers, EditorHistoryService} from '@datavisool/sdk/plugin/contracts/editorHistory';

const HISTORY_LIMIT = 100;

interface HistoryEntry {
    readonly operationId: string;
    readonly data: unknown;
    previous?: HistoryEntry;
    next?: HistoryEntry;
}

export default class HistoryOperator implements EditorHistoryService {
    private readonly handlers = new Map<string, EditorHistoryHandlers<unknown>>();
    private first?: HistoryEntry;
    private current?: HistoryEntry;
    private appliedCount = 0;
    private revision = 0;
    private replaying = false;

    constructor(private readonly isAvailable: () => boolean = () => true) {}

    register<Data>(operationId: string, handlers: EditorHistoryHandlers<Data>): () => void {
        if (!this.isAvailable()) throw new Error('Editor history is unavailable.');
        if (typeof operationId !== 'string' || !operationId.trim()
            || typeof handlers?.undo !== 'function' || typeof handlers.redo !== 'function') {
            throw new TypeError('Editor history requires an operation ID and both handlers.');
        }
        if (this.handlers.has(operationId)) throw new Error('Editor history operation already registered: ' + operationId);
        const registration = {undo: handlers.undo.bind(handlers), redo: handlers.redo.bind(handlers)} as EditorHistoryHandlers<unknown>;
        this.handlers.set(operationId, registration);
        return () => {
            if (this.handlers.get(operationId) === registration) this.handlers.delete(operationId);
        };
    }

    recordChange(operationId: string, data: unknown): boolean {
        if (this.replaying || !this.isAvailable() || !this.handlers.has(operationId)) return false;
        const entry: HistoryEntry = {operationId, data, previous: this.current};
        if (this.current) this.current.next = entry;
        else this.first = entry;
        this.current = entry;
        this.appliedCount++;
        if (this.appliedCount > HISTORY_LIMIT) {
            this.first = this.first!.next;
            this.first!.previous = undefined;
            this.appliedCount--;
        }
        return true;
    }

    undo(): boolean { return this.replay('undo'); }

    redo(): boolean { return this.replay('redo'); }

    private replay(direction: 'undo' | 'redo'): boolean {
        if (this.replaying || !this.isAvailable()) return false;
        const next = this.current ? this.current.next : this.first;
        const entry = direction === 'undo' ? this.current : next;
        if (!entry) return false;
        const handlers = this.handlers.get(entry.operationId);
        if (!handlers) return false;

        const revision = this.revision;
        this.replaying = true;
        try {
            if (handlers[direction](entry.data) !== true || this.revision !== revision) return false;
            this.current = direction === 'undo' ? entry.previous : entry;
            this.appliedCount += direction === 'undo' ? -1 : 1;
            return true;
        } finally {
            this.replaying = false;
        }
    }

    reset(): void {
        this.first = undefined;
        this.current = undefined;
        this.appliedCount = 0;
        this.revision++;
    }

    dispose(): void {
        this.reset();
        this.handlers.clear();
    }
}
