/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconLandscape} from '@datavisool/icons';
import {observable, runInAction} from 'mobx';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {brandLogoChangedKey, type BrandLogo} from '@datavisool/sdk/plugin/contracts/brand';
import {settingsKey} from '@datavisool/sdk/plugin/contracts/settings';
import {LocalizedText} from '@datavisool/ui/basic';
import {createWorkbenchRequests} from '@/shared/workbench/pageServices.ts';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';

const BrandSettings = lazy(() => import('./BrandSettings.tsx'));
const logos = {
    main: {url: '/static/logo/main-logo.png', uploadUrl: '/api/config/updateMainLogo'},
    icon: {url: '/static/logo/logo.png', uploadUrl: '/api/config/updateLogo'},
};

export function createSettingsBrandPlugin(): Plugin {
    return {
        id: 'settings-brand',
        name: '品牌设置',
        description: '配置主界面及登录页显示的品牌图片。',
        logo: {type: 'icon', name: 'IconLandscape'},
        category: 'workbench',
        version: '0.1.0',
        requires: [backendRequestKey, globalMessageKey, settingsKey],
        provides: [],
        activate(context) {
            const globalMessage = context.get(globalMessageKey);
            const requests = createWorkbenchRequests(context);
            const images = observable({main: logos.main.url, icon: logos.icon.url});

            function upload(logo: BrandLogo, file: File) {
                if (!requests.canOperate()) return Promise.resolve();
                const form = new FormData();
                form.append('file', file);
                const update = requests.upload<boolean>(logos[logo].uploadUrl, form).then(async saved => {
                    if (saved === true) {
                        runInAction(() => { images[logo] = logos[logo].url + '?' + Date.now(); });
                        await context.emit(brandLogoChangedKey, logo).catch(error => console.error('Brand update notification failed.', error));
                        void globalMessage.success(<LocalizedText source="已保存"/>);
                    } else if (saved !== null) {
                        void globalMessage.error(<LocalizedText source="保存失败"/>);
                    }
                }).catch(() => {
                    void globalMessage.error(<LocalizedText source="保存失败"/>);
                });
                return requests.trackWrite(update);
            }

            const withdraw = context.get(settingsKey).registerSection({
                id: 'brand', order: 30, title: '品牌', subtitle: '设置系统主界面与登录页展示的品牌图片。', icon: <IconLandscape size={20}/>,
                View: () => <BrandSettings images={images} upload={upload}/>,
            });
            context.onStop({withdraw});
        },
    };
}
