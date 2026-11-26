/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

export interface EditorHistoryHandlers<Data> {
    undo(data: Data): boolean;
    redo(data: Data): boolean;
}

export interface EditorHistoryService {
    /** Register handlers for an operation ID. After cleanup, its history position waits for a handler to be registered again. */
    register<Data>(operationId: string, handlers: EditorHistoryHandlers<Data>): () => void;
    /** Record the data of an operation that has already been applied. */
    recordChange(operationId: string, data: unknown): boolean;
    undo(): boolean;
    redo(): boolean;
    /** Clear the current history while keeping all operation registrations. */
    reset(): void;
}

declare module '../../plugin.js' {
    interface PluginServices {
        editorHistory: EditorHistoryService;
    }
}
