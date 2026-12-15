/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useEffect, useRef, useState} from 'react';
import {CodeEditor, type CodeEditorProps} from '@datavisool/ui';
import {Glyph, Tool} from './Glyph.tsx';
import type {Program} from './model.ts';

const languages = {html: 'HTML', css: 'CSS', javascript: 'JavaScript'};
export type Language = keyof typeof languages;
type Editor = NonNullable<Parameters<NonNullable<CodeEditorProps['onEditorReady']>>[0]>;
export type Location = {offset: number};
const placeholders = {html: '<div id="app"></div>', css: '#app { }', javascript: 'ctx.onDataChange(data => { … })'};

function Surface({
    file,
    value,
    change,
    indent,
    active,
    location,
    cursor,
    register,
}: {
    file: Language;
    value: string;
    change(value: string): void;
    indent: number;
    active: boolean;
    location?: Location;
    cursor(text: string): void;
    register(editor: Editor | null): void;
}) {
    const [editor, ready] = useState<Editor | null>(null);
    const wrapper = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!editor || !active) return;
        register(editor);
        const refresh = () => {
            const pos = editor.getCursor();
            cursor('行 ' + (pos.line + 1) + '，列 ' + (pos.ch + 1));
        };
        const observer = new ResizeObserver(() => editor.refresh());
        observer.observe(wrapper.current!);
        refresh();
        editor.on('cursorActivity', refresh);
        return () => {
            editor.off('cursorActivity', refresh);
            observer.disconnect();
            register(null);
        };
    }, [editor, active, register, cursor]);
    useEffect(() => {
        if (!editor) return;
        editor.setOption('indentUnit', indent);
        editor.setOption('tabSize', indent);
        editor.setOption('viewportMargin', 25);
    }, [editor, indent]);
    useEffect(() => {
        if (!editor || !active || !location) return;
        const pos = editor.posFromIndex(location.offset);
        const line = editor.addLineClass(pos.line, 'background', 'cm-target');
        editor.setCursor(pos);
        editor.scrollIntoView(pos, Math.min(160, wrapper.current!.clientHeight / 3));
        editor.focus();
        const clear = () => {
            editor.removeLineClass(line, 'background', 'cm-target');
        };
        editor.on('change', clear);
        return () => {
            editor.off('change', clear);
            clear();
        };
    }, [editor, active, location]);
    return (
        <div ref={wrapper} className="uc-cm" hidden={!active}>
            <CodeEditor
                language={file}
                fullScreen={false}
                lineWrapping
                foldGutter={false}
                height="100%"
                showStatusBar={false}
                value={value}
                onEditorReady={ready}
                onChange={(text) => change(text ?? '')}
                placeholder={placeholders[file]}
            />
        </div>
    );
}

interface Props {
    code: Program;
    update(patch: Partial<Program>): void;
    language: Language;
    setLanguage(language: Language): void;
    status: string;
    location?: Location;
    unfold?: () => void;
    expand: React.ReactNode;
}
export function SourcePane({code, update, language, setLanguage, status, location, unfold, expand}: Props) {
    const [editor, register] = useState<Editor | null>(null);
    const [indent, setIndent] = useState(2);
    const [cursor, setCursor] = useState('');
    const [find, setFind] = useState(false);
    const [query, setQuery] = useState('');
    const [miss, setMiss] = useState(false);
    const input = useRef<HTMLInputElement>(null);
    const [visited, setVisited] = useState<Language[]>([language]);
    if (!visited.includes(language)) setVisited([...visited, language]);
    const openSearch = () => {
        setFind(true);
        setMiss(false);
        if (editor?.somethingSelected()) setQuery(editor.getSelection());
        requestAnimationFrame(() => {
            input.current?.focus();
            input.current?.select();
        });
    };
    const dismiss = () => {
        setFind(false);
        editor?.focus();
    };
    const search = () => {
        if (!editor || !query) return;
        const start = editor.indexFromPos(editor.getCursor('to'));
        const value = editor.getValue();
        const result = value.indexOf(query, start);
        const offset = result < 0 ? value.indexOf(query) : result;
        setMiss(offset === -1);
        if (offset >= 0) {
            const pos = editor.posFromIndex(offset);
            editor.setSelection(pos, editor.posFromIndex(offset + query.length));
            editor.scrollIntoView(pos, 80);
        }
    };
    return (
        <div
            className="uc-main"
            onKeyDown={(event) => {
                if ((event.ctrlKey || event.metaKey) && event.key === 'f') {
                    event.preventDefault();
                    openSearch();
                } else if (event.key === 'Escape' && find) {
                    event.stopPropagation();
                    dismiss();
                }
            }}
        >
            <div className="tabs toolbar">
                {unfold && <Tool name="rail" title="展开侧栏" className="uc-unfold" onClick={unfold} />}
                {(Object.keys(languages) as Language[]).map((k) => (
                    <button
                        key={k}
                        type="button"
                        aria-label={languages[k]}
                        aria-pressed={language === k}
                        className={'tab ' + (language === k ? 'active' : '')}
                        onClick={() => {
                            setFind(false);
                            setLanguage(k);
                        }}
                    >
                        {k === 'html' ? (
                            <Glyph name="html" />
                        ) : k === 'css' ? (
                            <span className="hash">#</span>
                        ) : (
                            <span className="js">JS</span>
                        )}
                        {languages[k]}
                    </button>
                ))}
                <div className="space" />
                <Tool className="uc-search" name="search" title="查找代码" onClick={openSearch} />
                {expand}
            </div>
            <div className="edit">
                {visited.map((k) => (
                    <Surface
                        key={k}
                        file={k}
                        active={language === k}
                        value={code[k]}
                        change={(text) => update({[k]: text})}
                        cursor={setCursor}
                        register={register}
                        indent={indent}
                        location={k === 'javascript' ? location : undefined}
                    />
                ))}
                {find && (
                    <form
                        className="uc-find"
                        onSubmit={(e) => {
                            e.preventDefault();
                            search();
                        }}
                    >
                        <input
                            ref={input}
                            placeholder="查找内容"
                            value={query}
                            onChange={(e) => {
                                setMiss(false);
                                setQuery(e.target.value);
                            }}
                        />
                        {miss && <span className="secondary">无结果</span>}
                        <button type="submit" className="icon" title="下一个">
                            <Glyph name="down" />
                        </button>
                        <Tool name="x" title="关闭查找" onClick={dismiss} />
                    </form>
                )}
            </div>
            <div className="uc-status">
                <span className={'statusok ' + (status === '运行错误' ? 'error' : status === '运行中' ? '' : 'warn')}>
                    <Glyph name={status === '运行中' ? 'tick' : 'warn'} />
                    {status === '运行中' ? '运行正常' : status}
                </span>
                <span className="space" />
                <span>{cursor}</span>
                <button onClick={() => setIndent(indent === 2 ? 4 : 2)}>缩进 {indent} 空格</button>
                <span>UTF-8</span>
            </div>
        </div>
    );
}
