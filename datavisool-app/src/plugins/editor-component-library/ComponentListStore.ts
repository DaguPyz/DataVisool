/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {action, makeObservable, observable} from "mobx";
import type {DesignerCatalogCategories, DesignerCatalogComponent} from '@datavisool/sdk/plugin/contracts/designerCatalog';

export class ComponentListStore {
    private accepting = true;
    private disposed = false;
    private readonly pauseCleanups = new Set<() => void>();

    constructor() {
        makeObservable(this, {
            categories: observable,
            subCategories: observable,
            search: observable,
            categoryLists: observable.ref,
            compInfoArr: observable.ref,
            setCategoryLists: action,
            updateComponents: action,
            setCategories: action,
            setSubCategories: action,
            setSearch: action,
            doInit: action
        })
    }

    categoryLists: DesignerCatalogCategories | undefined = undefined;

    compInfoArr: readonly DesignerCatalogComponent[] = [];

    categories: string = "all";

    subCategories: string = "all";

    search: string = "";

    get isAccepting() { return this.accepting && !this.disposed; }

    registerPauseCleanup(cleanup: () => void) {
        if (this.disposed) {
            return () => undefined;
        }
        this.pauseCleanups.add(cleanup);
        if (!this.accepting) {
            try { cleanup(); } catch (error) { console.error('清理组件库拖拽失败', error); }
        }
        return () => { this.pauseCleanups.delete(cleanup); };
    }

    pause() {
        if (!this.isAccepting) return;
        this.accepting = false;
        for (const cleanup of [...this.pauseCleanups]) {
            try { cleanup(); } catch (error) { console.error('清理组件库拖拽失败', error); }
        }
    }

    resume() { if (!this.disposed) this.accepting = true; }

    dispose() {
        if (this.disposed) return;
        this.pause();
        this.disposed = true;
        this.pauseCleanups.clear();
    }

    setCategories = (categories: string) => { if (this.isAccepting) this.categories = categories; };

    setSubCategories = (subCategories: string) => { if (this.isAccepting) this.subCategories = subCategories; };

    setSearch = (search: string) => { if (this.isAccepting) this.search = search; };

    setCategoryLists = (lists: DesignerCatalogCategories) => {
        if (!this.isAccepting) return;
        this.categoryLists = lists;
        if (!lists.categories.some(({key}) => key === this.categories)) this.categories = 'all';
        if (!lists.subCategories.some(({key, parentKey}) => key === this.subCategories
            && (this.categories === 'all' || key === 'all' || parentKey === this.categories))) this.subCategories = 'all';
    };

    updateComponents = (components: readonly DesignerCatalogComponent[]) => {
        if (!this.isAccepting) return;
        this.compInfoArr = components.filter(({baseInfo}) => !['LoopContainer', 'group'].includes(baseInfo.compKey));
    };

    doInit = (components: readonly DesignerCatalogComponent[]) => {
        if (!this.isAccepting) return;
        this.updateComponents(components);
        this.search = "";
    }

}
