/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {cloneDeep} from 'lodash';
import type {DesignerCatalog, DesignerCatalogCategory, DesignerCatalogComponent, DesignerCatalogInitialConfig} from '@datavisool/sdk/plugin/contracts/designerCatalog';
import type DesignerDefinitionRegistry from '@/plugins/designer-runtime/internal/designer/loader/DesignerDefinitionRegistry.ts';
import {componentDocumentIndex} from './internal/catalog/componentDocumentation.ts';

function readComponent(registry: DesignerDefinitionRegistry, key: string): DesignerCatalogComponent | undefined {
    const definition = registry.definitions[key];
    if (!definition) return;
    const baseInfo = Object.freeze(cloneDeep(definition.getBaseInfo()));
    const generatedDocument = componentDocumentIndex.documents.find(document => document.componentType === key);
    const document = registry.remoteComponents[key]?.documentInfo ?? generatedDocument;
    return Object.freeze({
        key,
        baseInfo,
        chartImage: definition.getChartImg(),
        ...(document ? {aiDocumentation: Object.freeze({
            ...cloneDeep(document),
            componentInfo: Object.freeze(cloneDeep(document.componentInfo)),
        })} : {}),
    });
}

/** Translate legacy definitions into detached data without exposing definition instances. */
export function createDesignerCatalog(registry: DesignerDefinitionRegistry): DesignerCatalog {
    return {
        listCustomCategories() {
            const categories: DesignerCatalogCategory[] = [];
            const subCategories: DesignerCatalogCategory[] = [];
            for (const [key, definition] of Object.entries(registry.definitions)) {
                try {
                    const category = definition.getCategorize?.();
                    const subCategory = definition.getSubCategorize?.();
                    if (category?.icon) categories.push(Object.freeze({...category}));
                    else if (category) console.error('自定义组件的分类必须指定icon');
                    if (subCategory?.parentKey) subCategories.push(Object.freeze({...subCategory}));
                    else if (subCategory) console.error('自定义组件的子类型必须指定parentKey');
                } catch (error) {
                    console.error(`读取组件 ${key} 的分类失败`, error);
                }
            }
            return Object.freeze({categories: Object.freeze(categories), subCategories: Object.freeze(subCategories)});
        },
        listComponents() {
            return Object.freeze(Object.keys(registry.definitions)
                .map(key => readComponent(registry, key))
                .filter((component): component is DesignerCatalogComponent => component !== undefined));
        },
        getComponent(key) {
            return readComponent(registry, key);
        },
        createInitialConfig(key): DesignerCatalogInitialConfig | undefined {
            const definition = registry.definitions[key];
            if (!definition) return;
            const config: unknown = cloneDeep(definition.getInitConfig());
            if (!config || typeof config !== 'object' || Array.isArray(config)) return;
            return config as DesignerCatalogInitialConfig;
        },
    };
}
