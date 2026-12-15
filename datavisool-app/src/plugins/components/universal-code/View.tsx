/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState} from 'react';
import {cloneDeep, isEqual} from 'lodash';
import {createDesignerReactView} from '@/shared/designer/createDesignerReactView.tsx';
import {mountSandbox} from './mountSandbox.ts';
import {type CodeConfig, emptyProgram} from './model.ts';

export interface CodeViewHandle {
    updateConfig(config: CodeConfig): void;
    changeData(value: unknown): void;
    runAction(id: string, value: unknown): void;
}

interface Props {
    config: CodeConfig;
    emit(id: string, value: unknown): void;
}

export const CodeView = forwardRef<CodeViewHandle, Props>(function CodeView({config, emit}, ref) {
    const host = useRef<HTMLDivElement>(null);
    const frame = useRef<ReturnType<typeof mountSandbox>>();
    const [code, setCode] = useState(() => cloneDeep(config.code ?? emptyProgram()));
    const latest = useRef(config.data?.value);
    const [error, setError] = useState('');

    useLayoutEffect(() => {
        setError('');
        if (!host.current || (!code.html && !code.javascript && !code.css && !code.dependencies.length)) return;
        const instance = mountSandbox(host.current, code, latest.current, emit, setError);
        frame.current = instance;
        return () => {
            frame.current = undefined;
            instance.destroy();
        };
    }, [code, emit]);

    useImperativeHandle(ref, () => ({
        updateConfig(next) {
            if (!isEqual(next.code, code)) setCode(cloneDeep(next.code ?? emptyProgram()));
        },
        changeData(value) {
            latest.current = value;
            frame.current?.changeData(value);
        },
        runAction(id, value) { frame.current?.runAction(id, value); },
    }), [code]);

    return <div style={{position: 'relative', width: '100%', height: '100%', overflow: 'hidden'}}>
        <div ref={host} style={{width: '100%', height: '100%'}}/>
        {error && <div role="alert" style={{position: 'absolute', inset: 0, overflow: 'auto', padding: 10,
            font: '13px/1.6 monospace', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
            background: '#180f1eeb', color: '#ffabb8'}}>{error}</div>}
    </div>;
});

export const CanvasView = createDesignerReactView(CodeView);
