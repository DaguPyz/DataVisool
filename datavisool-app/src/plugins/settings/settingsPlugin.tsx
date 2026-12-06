/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconSettings as SettingsIcon} from '@datavisool/icons';
import {lazy} from 'react';
import {observable, runInAction} from 'mobx';
import {observer} from 'mobx-react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {RoleType} from '@datavisool/sdk/plugin/contracts/session';
import {settingsKey, type SettingsSection} from '@datavisool/sdk/plugin/contracts/settings';
import {i18nKey, createI18nBinding} from '@datavisool/sdk/plugin/contracts/i18n';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';
import {workbenchPagesKey} from '@datavisool/sdk/plugin/contracts/workbenchPages';

const Setting = lazy(() => import('./Setting.tsx'));

export function createSettingsPlugin(): Plugin {
    return {
        id: 'settings',
        name: '设置',
        description: '组织工作台设置页面及其各功能分区。',
        logo: {type: 'icon', name: 'IconSettings'},
        category: 'workbench',
        version: '0.1.0',
        requires: [i18nKey, workbenchPagesKey],
        provides: [settingsKey],
        activate(context) {
            const i18n = createI18nBinding(context);
            const sections = new Map<string, SettingsSection>();
            const snapshot = observable.box<readonly SettingsSection[]>([], {deep: false});
            let accepting = true;

            function publish() {
                // Keep the current view mounted until shutdown commits or is cancelled.
                if (!accepting) return;
                runInAction(() => snapshot.set([...sections.values()].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))));
            }
            const SettingsPage = observer(() => <Setting {...i18n} sections={snapshot.get()}/>);

            context.onStop({
                pause() { accepting = false; },
                cancel() { accepting = true; publish(); },
            });
            context.onDispose(() => {
                accepting = false;
                sections.clear();
                runInAction(() => snapshot.set([]));
            });
            context.provide(settingsKey, {
                registerSection(section) {
                    if (!accepting) throw new Error('The settings plugin is stopping.');
                    if (!section.id.trim() || sections.has(section.id)) {
                        throw new Error(`Invalid or duplicate settings section ID '${section.id}'.`);
                    }
                    const entry = {...section};
                    sections.set(entry.id, entry);
                    publish();
                    return () => {
                        if (sections.get(entry.id) !== entry) return;
                        sections.delete(entry.id);
                        publish();
                    };
                },
            }, {registerSection: 'cleanup'});
            registerWorkbenchPage(context, {
                key: 'setting',
                aliases: ['userInfo'],
                render: () => <SettingsPage/>,
                menu: {label: '设置', order: 90, icon: <SettingsIcon {...workbenchIconProps}/>, roles: [RoleType.SYSTEM_ADMIN]},
            });
        },
    };
}
