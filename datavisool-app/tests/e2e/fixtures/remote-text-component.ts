/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

interface RemoteTextComponentOptions {
    name: string;
    type: string;
    text: string;
    revision: string;
}

export function remoteTextComponent({name, type, text, revision}: RemoteTextComponentOptions) {
    return Buffer.from(`(() => {
        const {AbstractDesignerController, AbstractDesignerDefinition} = window.DataVisoolSDK;
        class TextController extends AbstractDesignerController {
            async create(container, config, executor, index) {
                await super.create(container, config, executor, index);
                this.element = document.createElement('div');
                this.element.dataset.fixtureRevision = ${JSON.stringify(revision)};
                this.changeData(config.data.value);
                container.append(this.element);
            }
            getConfig() { return this.config; }
            update(config) { this.config = {...this.config, ...config}; }
            changeData(value) { if (this.element) this.element.textContent = value; }
            destroy() { this.element?.remove(); super.destroy(); }
        }
        window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ = class extends AbstractDesignerDefinition {
            getBaseInfo() {
                return {compName: ${JSON.stringify(name)}, compKey: ${JSON.stringify(type)}, categorize: 'info', width: 320, height: 100, source: 'remote'};
            }
            getController() { return TextController; }
            getInitConfig() {
                return {base: {type: ${JSON.stringify(type)}}, data: {sourceType: 'static', value: ${JSON.stringify(text)}}};
            }
            getChartImg() { return null; }
        };
    })();`);
}
