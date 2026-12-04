/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {ComponentControllerHost} from '@/plugins/designer-runtime/internal/framework/core/ComponentControllerHost.ts';
import {describe, expect, it} from 'vitest';

import {act, render, screen, waitFor} from '@testing-library/react';
import BaseImageComponent from '@/plugins/components/base-image/BaseImageComponent.tsx';
import {FixtureDataUpdater as ComponentDataUpdater} from './support/dataSourceFixture.ts';
import {startCanvasContextMenuFixture} from './support/contextMenuFixture.ts';
import {createRuntimeWithNavigation} from './support/sceneNavigationFixture.ts';
import DesignerManager from '@/plugins/designer-runtime/internal/designer/manager/DesignerManager';
import {DesignerScene} from '@datavisool/sdk/types';

import {mountBuiltin} from './support/builtinComponentDefinition.ts';

describe('BaseImageComponent data source support', () => {
    it('uses the data source value before the style source', () => {
        render(
            <BaseImageComponent
                style={{
                    type: 'online',
                    onLineUrl: 'https://example.com/style.png',
                    opacity: 0.6,
                }}
                data={{
                    sourceType: 'static',
                    value: {url: 'https://example.com/data.png'},
                }}
            />
        );

        expect(screen.getByAltText('图片组件')).toHaveAttribute('src', 'https://example.com/data.png');
    });

    it('loads a static image path from the site root', () => {
        render(<BaseImageComponent style={{type: 'online', onLineUrl: '/static/images/example.png'}} />);
        expect(screen.getByAltText('图片组件')).toHaveAttribute('src', '/static/images/example.png');
    });

    it('falls back to the style source when the data value is empty', () => {
        render(
            <BaseImageComponent
                style={{
                    type: 'local',
                    localUrl: 'https://example.com/style.png',
                }}
                data={{
                    sourceType: 'static',
                    value: '',
                }}
            />
        );

        expect(screen.getByAltText('图片组件')).toHaveAttribute('src', 'https://example.com/style.png');
    });

    it('shows the placeholder when neither data nor style can resolve a source', () => {
        render(
            <BaseImageComponent
                style={{
                    type: 'online',
                    onLineUrl: '',
                }}
                data={{
                    sourceType: 'static',
                    value: '',
                }}
            />
        );

        expect(screen.getByText('请配置图片链接、上传图片或绑定数据源')).toBeInTheDocument();
    });

    it('loads an imported static image value through the Web host and displays the rewritten address', async () => {
        const application = await startCanvasContextMenuFixture();
        const runtime = createRuntimeWithNavigation();
        const container = document.createElement('div');
        document.body.appendChild(container);
        const manager = new DesignerManager(DesignerScene.DEFAULT, runtime);
        const config = {base: {id: 'image'}, data: {sourceType: 'static', staticData: {value: {data: {url: 'images/imported.png'}}}}};
        const controller = (await mountBuiltin('base-image', container, config as any))!;
        controller.bindHost(new ComponentControllerHost(controller, {createUpdater: (success, fail) => new ComponentDataUpdater(success, fail, manager)}));
        try {
            controller.loadComponentData();
            await waitFor(() => expect(container.querySelector('img')).toHaveAttribute('src', 'images/imported.png'));
        } finally {
            await act(async () => controller.destroy());
            container.remove();
            runtime.dispose();
            await application.stop();
        }
    });
});
