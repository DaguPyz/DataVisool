/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {fireEvent, render, screen, within} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {Suspense} from 'react';
import {BaseTextStyleConfig} from '@/plugins/components/base-text/BaseTextConfig';
import {registerBaseButton} from './support/baseButtonDefinition.ts';
import {BaseInputStyleConfig} from '@/plugins/components/base-input/BaseInputConfig';
import {BaseSelectStyleConfig} from '@/plugins/components/base-select/BaseSelectConfig';
import {BaseTableStyleConfig} from '@/plugins/components/base-table/BaseTableConfig';

function makeController(config: Record<string, any>) {
    return {getConfig: () => config, update: vi.fn()};
}

function changeNumber(value: string, nextValue: string) {
    fireEvent.change(screen.getByDisplayValue(value), {target: {value: nextValue}});
}

function chooseOption(select: HTMLElement, optionName: string) {
    fireEvent.click(select);
    fireEvent.click(screen.getByRole('option', {name: optionName}));
}

describe('built-in GUI config field writes', () => {
    beforeEach(() => {
        window.DATAVISOOL_ENV = {fonts: [
            {label: 'Arial', value: 'Arial'},
            {label: 'Roboto', value: 'Roboto'},
        ]} as never;
    });

    it('writes BaseText content, numeric style, and alignment through their nested paths', () => {
        const config = {
            data: {value: '旧文本'},
            style: {fontSize: 12, letterSpacing: 0, lineHeight: 1.5, textAlign: 'left'},
        };
        const controller = makeController(config);
        const view = render(<BaseTextStyleConfig controller={controller as never}/>);

        fireEvent.change(screen.getByDisplayValue('旧文本'), {target: {value: '新文本'}});
        expect(controller.update).toHaveBeenLastCalledWith({data: {value: '新文本'}});
        changeNumber('12', '18');
        expect(controller.update).toHaveBeenLastCalledWith({style: {fontSize: 18}});
        const fontSize = view.container.querySelector('input[type="number"]');
        expect(fontSize).toHaveValue(12);
        config.style.fontSize = 18;
        view.rerender(<BaseTextStyleConfig controller={controller as never}/>);
        expect(fontSize).toHaveValue(18);

        const textAlignment = view.container.querySelector('[role="radiogroup"]');
        expect(textAlignment).not.toBeNull();
        fireEvent.click(within(textAlignment as HTMLElement).getAllByRole('radio')[1]);
        expect(controller.update).toHaveBeenLastCalledWith({style: {textAlign: 'center'}});
    });

    it('writes BaseButton text, zero-valued radius, and select fields', async () => {
        const controller = makeController({style: {
            content: '继续', borderRadius: 4, borderStyle: 'solid', color: '#112233',
        }});
        const Panel = registerBaseButton().getMenuToConfigContentMap().style;
        const view = render(<Suspense><Panel controller={controller} fontOptions={window.DATAVISOOL_ENV.fonts}/></Suspense>);
        fireEvent.click(await screen.findByRole('button', {name: '基础'}));

        fireEvent.change(screen.getByDisplayValue('继续'), {target: {value: '确认'}});
        expect(controller.update).toHaveBeenLastCalledWith({style: {content: '确认'}});
        changeNumber('4', '0');
        expect(controller.update).toHaveBeenLastCalledWith({style: {borderRadius: 0}});

        chooseOption(screen.getAllByRole('combobox')[1], '虚线');
        expect(controller.update).toHaveBeenLastCalledWith({style: {borderStyle: 'dashed'}});

        fireEvent.click(view.container.querySelectorAll('button[aria-haspopup="dialog"]')[0]);
        fireEvent.change(screen.getByLabelText('选择颜色颜色'), {target: {value: '#abcdef'}});
        expect(controller.update).toHaveBeenLastCalledWith({style: {color: '#abcdef'}});
    });

    it('writes BaseInput zero-valued radius and font selection', () => {
        const controller = makeController({style: {borderRadius: 4, fontFamily: 'Arial'}});
        render(<BaseInputStyleConfig controller={controller as never} fontOptions={window.DATAVISOOL_ENV.fonts}/>);
        fireEvent.click(screen.getByRole('button', {name: '基础'}));

        changeNumber('4', '0');
        expect(controller.update).toHaveBeenLastCalledWith({style: {borderRadius: 0}});
        chooseOption(screen.getAllByRole('combobox')[0], 'Roboto');
        expect(controller.update).toHaveBeenLastCalledWith({style: {fontFamily: 'Roboto'}});
    });

    it('writes BaseSelect zero line width and option height to style', () => {
        const controller = makeController({style: {lineWidth: 1, optionHeight: 32}});
        render(<BaseSelectStyleConfig controller={controller as never}/>);
        fireEvent.click(screen.getByRole('button', {name: '基础'}));
        fireEvent.click(screen.getByRole('button', {name: '下拉选项'}));

        changeNumber('32', '36');
        expect(controller.update).toHaveBeenLastCalledWith({style: {optionHeight: 36}});
        changeNumber('1', '0');
        expect(controller.update).toHaveBeenLastCalledWith({style: {lineWidth: 0}});
    });

    it('writes BaseTable zero height, carousel switch, and nested column edits', () => {
        const controller = makeController({style: {
            header: {height: 32},
            body: {enableCarousel: false, carouselSpeed: 2, carouselPauseSeconds: 0.08, pageSize: 10},
            columns: [{key: 'name', width: 120, label: '名称', textAlign: 'left'}],
        }});
        render(<BaseTableStyleConfig controller={controller as never}/>);

        fireEvent.click(screen.getByRole('button', {name: '表头'}));
        changeNumber('32', '0');
        expect(controller.update).toHaveBeenLastCalledWith({style: {header: {height: 0}}});

        fireEvent.click(screen.getByRole('button', {name: '表体'}));
        fireEvent.click(screen.getByRole('switch'));
        expect(controller.update).toHaveBeenLastCalledWith({style: {body: {enableCarousel: true}}});

        fireEvent.click(screen.getByRole('button', {name: /表格列/}));
        fireEvent.change(screen.getByDisplayValue('name'), {target: {value: 'title'}});
        expect(controller.update).toHaveBeenLastCalledWith({style: {
            columns: [{key: 'title', width: 120, label: '名称', textAlign: 'left'}],
        }});
    });

    it('refreshes nested table fields and conditional controls without closing open groups', async () => {
        const config = {
            style: {
                body: {enableCarousel: false, carouselSpeed: 2},
                columns: [{key: 'name', width: 120, label: '名称', textAlign: 'left'}],
            },
        };
        const controller = makeController(config);
        const view = render(<BaseTableStyleConfig controller={controller as never}/>);
        const body = screen.getByRole('button', {name: '表体'});
        const columns = screen.getByRole('button', {name: /表格列/});
        fireEvent.click(body);
        fireEvent.click(columns);
        const width = screen.getByDisplayValue('120');

        config.style = {
            body: {enableCarousel: true, carouselSpeed: 3},
            columns: [{key: 'name', width: 180, label: '改后名称', textAlign: 'left'}],
        };
        view.rerender(<BaseTableStyleConfig controller={controller as never}/>);
        expect(await screen.findByDisplayValue('180')).toBe(width);
        expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
        expect(screen.getByDisplayValue('3')).toBeInTheDocument();
        expect(screen.getByDisplayValue('改后名称')).toBeInTheDocument();
        expect(body).toHaveAttribute('aria-expanded', 'true');
        expect(columns).toHaveAttribute('aria-expanded', 'true');
    });

    it('refreshes the row colors in place and keeps the other color when editing one', () => {
        const config = {style: {
            body: {
                pageSize: 5,
                lineBackground: ['#112233', '#445566'],
            },
        }};
        const controller = makeController(config);
        const view = render(<BaseTableStyleConfig controller={controller as never}/>);

        const body = screen.getByRole('button', {name: '表体'});
        fireEvent.click(body);
        changeNumber('5', '8');
        expect(controller.update).toHaveBeenLastCalledWith({style: {body: {pageSize: 8}}});

        const colors = screen.getByRole('list', {name: '多色选择'});
        const firstRowColor = within(within(colors).getAllByRole('listitem')[0]).getByRole('button', {name: '单色'});
        fireEvent.click(firstRowColor);
        const color = screen.getByLabelText('选择颜色颜色');
        expect(color).toHaveValue('#112233');
        fireEvent.change(color, {target: {value: '#abcdef'}});
        expect(controller.update).toHaveBeenLastCalledWith({style: {
            body: {lineBackground: ['#abcdef', '#445566']},
        }});

        config.style.body.lineBackground = ['#778899', '#aabbcc'];
        view.rerender(<BaseTableStyleConfig controller={controller as never}/>);
        expect(body).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByLabelText('选择颜色颜色')).toBe(color);
        expect(color).toHaveValue('#778899');
        fireEvent.change(color, {target: {value: '#abcdef'}});
        expect(controller.update).toHaveBeenLastCalledWith({style: {
            body: {lineBackground: ['#abcdef', '#aabbcc']},
        }});
    });
});
