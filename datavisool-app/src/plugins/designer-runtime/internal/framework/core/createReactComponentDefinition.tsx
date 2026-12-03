/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {Component, lazy} from 'react';
import {cloneDeep} from 'lodash';
import {ObjectUtil} from '@datavisool/sdk';
import {AbstractDesignerController, AbstractDesignerDefinition, type BPExecutor} from '@datavisool/sdk/core';
import {AnimationConfig, BaseInfo, FilterConfig, ThemeConfig} from '@datavisool/sdk/host';
import type {
    DesignerReactComponent, DesignerReactViewProps,
} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import type {ComponentBaseProps, IThemeItem, UpdateOptions} from '@datavisool/sdk/types';

type Frame = Pick<DesignerReactViewProps, 'config'>;

/** Uses the same controller interface for the canvas, inspector and blueprint actions. */
export function createReactComponentDefinition(component: DesignerReactComponent): AbstractDesignerDefinition {
    const StylePanel = lazy(() => component.loadStylePanel());

    class Controller extends AbstractDesignerController<Component<DesignerReactViewProps, Frame>, ComponentBaseProps> {
        private frame: Frame = {config: {}};
        private eventLayerId?: string;

        override async create(container: HTMLElement, config: ComponentBaseProps, executor: BPExecutor, index?: number) {
            await super.create(container, config, executor, index);
            if (this.container !== container) return;
            this.frame = {config: cloneDeep(this.config ?? config)};
            const [{default: View}, {default: ComponentUtil}] = await Promise.all([
                component.loadView(), import('@/util/ComponentUtil.ts'),
            ]);
            if (this.container !== container) return;

            const firstFrame = this.frame;
            class Host extends Component<DesignerReactViewProps, Frame> {
                override state: Frame = {config: this.props.config};

                override render() {
                    return <View config={this.state.config} emit={this.props.emit}/>;
                }
            }

            const view = await ComponentUtil.createAndRender<Host, DesignerReactViewProps>(container, Host, {
                config: firstFrame.config,
                emit: eventId => {
                    if (this.eventLayerId !== undefined && this.config) {
                        this.bpExecutor?.triggerComponentEvent(this.eventLayerId, eventId, this.config, this.index);
                    }
                },
            });
            if (this.container !== container) return;
            this.instance = view;
            if (this.frame !== firstFrame) view?.setState(this.frame);
        }

        override getConfig() {
            return this.config;
        }

        override update(patch: ComponentBaseProps, options?: UpdateOptions) {
            if (!this.config) return;
            const config: ComponentBaseProps = ObjectUtil.merge(this.config, patch);
            this.config = config;
            if (options ? options.reRender : true) {
                this.frame = {config: cloneDeep(config)};
                this.instance?.setState(this.frame);
            }
        }

        override registerEvent() {
            if (this.instance) this.eventLayerId = this.config?.base?.id ?? '';
        }

        override updateTheme(theme: IThemeItem) {
            if (!this.config || !theme) return;
            const patch = component.getThemePatch?.(this.config, theme);
            if (patch) this.update(patch);
        }

        override destroy() {
            this.eventLayerId = undefined;
            this.frame = {config: {}};
            super.destroy();
        }
    }

    return new class extends AbstractDesignerDefinition<Controller, ComponentBaseProps> {
        override getBaseInfo() {
            return {...component.baseInfo};
        }

        override getChartImg() {
            return component.thumbnail;
        }

        override getInitConfig() {
            return component.createInitialConfig();
        }

        override getController() {
            return Controller;
        }

        override getMenuList() {
            return super.getMenuList().filter(({key}) => key === 'style');
        }

        override getMenuToConfigContentMap() {
            return {base: BaseInfo, style: StylePanel, animation: AnimationConfig, theme: ThemeConfig, filter: FilterConfig};
        }

        override getEventList() {
            return [...super.getEventList(), ...component.events.map(event => ({...event}))];
        }

        override getAiFeatureInfo() {
            return component.getAiFeatureInfo?.() ?? super.getAiFeatureInfo();
        }

        override getAiStylePromptTs() {
            return component.getAiStylePromptTs?.() ?? super.getAiStylePromptTs();
        }
    }();
}
