/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import {Visloom} from '@/visloom/index.ts';
import {createScreenFitPlugin} from '@/plugins/screen-fit/screenFitPlugin.ts';
import type {ScreenFitProps} from '@datavisool/sdk/plugin/contracts/screenFit';

const runtime = new Visloom();
const root = createRoot(document.getElementById('root')!);
document.documentElement.style.cssText = 'width:100%;height:100%';
document.body.style.cssText = 'width:100%;height:100%;margin:0;overflow:auto';
const state = {scale: [0, 0], changes: 0, ready: false};
await runtime.start([{
    id: 'screen-fit-consumer', version: '0.1.0', requires: ['screenFit'], provides: [],
    activate(context) { context.onStop({withdraw() { root.unmount(); }}); },
}, createScreenFitPlugin()]);

const {ScreenFit} = runtime.get('screenFit');
const mode = new URLSearchParams(location.search).get('mode') as ScreenFitProps['mode'];
Object.assign(window, {screenFitFixture: {
    state,
    mount() {
        root.render(<Suspense fallback={<div>Loading</div>}>
            <ScreenFit width={1000} height={800} mode={mode ?? 'scale'} delay={100}
                       scaleChange={(x, y) => { state.scale = [x, y]; state.changes++; }}>
                <div data-testid="canvas" style={{width: 1000, height: 800}}>Canvas</div>
            </ScreenFit>
        </Suspense>);
    },
    async stopProvider() {
        try { await runtime.stopPlugin('screen-fit'); return ''; }
        catch (error) { return String(error); }
    },
    async stop() {
        await runtime.stop();
        try { runtime.get('screenFit'); return false; }
        catch { return true; }
    },
}});
state.ready = true;
