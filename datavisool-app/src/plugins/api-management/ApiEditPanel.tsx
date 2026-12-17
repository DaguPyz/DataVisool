/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useId, useState} from 'react';
import {observer} from 'mobx-react';
import {IconPlay} from '@datavisool/icons';
import {Button, CodeEditor, Dialog, Input, Select, Tabs} from '@datavisool/ui';
import {LocalizedText} from '@datavisool/ui/basic';
import type {LocaleCode} from '@datavisool/sdk/plugin/contracts/i18n';
import type {WorkbenchPageServices} from '@/shared/workbench/pageServices.ts';
import {requestExternalData} from '@/util/requestExternalData.ts';
import DataUtil from '@/util/DataUtil.ts';
import type {ApiManagementStore, ICommonApi} from './ApiManagementStore.ts';
import styles from './ApiManagement.module.less';

const methodOptions = [
    {label: 'GET', value: 'GET'},
    {label: 'POST', value: 'POST'},
];

const editorProps = {
    language: 'json',
    fullScreen: true,
    showStatusBar: false,
    height: 'var(--api-editor-height)',
};

type TestResult = {status: 'loading' | 'failed'} | {status: 'success'; value: string};

async function testRequest({url, method, params, headers}: ICommonApi & {url: string}): Promise<TestResult> {
    try {
        const paramsObj = await DataUtil.resolveParams(params);
        const headersObj = await DataUtil.resolveHeaders(headers);
        const response = await requestExternalData(url, method || 'GET', headersObj, paramsObj);
        if (response !== null) return {status: 'success', value: JSON.stringify(response, null, 2)};
    } catch (error) {
        console.error('请求测试失败', error);
    }
    return {status: 'failed'};
}

const ApiEditPanel = observer(({store, services}: {
    store: ApiManagementStore;
    services: WorkbenchPageServices;
    locale: LocaleCode;
}) => {
    const tx = services.i18n.translate;
    const {currentItem, setCurrentItem, setModalVisible, saveItem} = store;
    const name = currentItem.name ?? '';
    const url = currentItem.url ?? '';
    const id = useId();
    const [tab, setTab] = useState('params');
    const [result, setResult] = useState<TestResult>();
    const close = () => setModalVisible(false);

    const updateRequest = (change: Pick<ICommonApi, 'url' | 'method' | 'params' | 'headers'>) => {
        setCurrentItem({...currentItem, ...change});
        setResult(undefined);
    };

    const test = async () => {
        if (!url.trim()) {
            services.globalMessage.warning(<LocalizedText source="请输入URL"/>);
            return;
        }

        const pending: TestResult = {status: 'loading'};
        setTab('result');
        setResult(pending);
        const next = await testRequest({...currentItem, url});
        // 切换标签后可能已经修改请求或发起了新测试，旧响应不能覆盖当前结果。
        setResult(current => current === pending ? next : current);
    };

    const requestEditor = (field: 'params' | 'headers') => (
        <CodeEditor
            key={field}
            {...editorProps}
            value={currentItem[field] ?? '{}'}
            onChange={value => updateRequest({[field]: value})}
        />
    );

    return (
        <Dialog
            title={<h2>{currentItem.id ? tx('编辑 API') : tx('新建 API')}</h2>}
            onClose={close}
            showClose
            mask
            maskClosable={false}
            centered
            width={768}
            className={styles.apiEditDialog}
            bodyClassName={styles.body}
        >
            <div className={styles.content}>
                <div className={styles.fields}>
                    <label htmlFor={`${id}-name`}>{tx('API 名称')}</label>
                    <Input
                        id={`${id}-name`}
                        autoFocus
                        value={name}
                        onChange={value => setCurrentItem({...currentItem, name: value})}
                        suffix={<span className={styles.count}>{name.length}/100</span>}
                        maxLength={100}
                        placeholder={tx('请输入 API 名称')}
                    />
                    <label htmlFor={`${id}-url`}>{tx('请求地址')}</label>
                    <div className={styles.address}>
                        <label className={styles.methodLabel} htmlFor={`${id}-method`}>{tx('请求方式')}</label>
                        <Select
                            id={`${id}-method`}
                            value={currentItem.method || 'GET'}
                            onChange={value => updateRequest({method: String(value)})}
                            options={methodOptions}
                            block
                        />
                        <Input
                            id={`${id}-url`}
                            value={url}
                            onChange={value => updateRequest({url: value})}
                            placeholder={tx('请输入完整的请求 URL')}
                        />
                    </div>
                </div>
                <Tabs
                    className={styles.tabs}
                    activeKey={tab}
                    onChange={setTab}
                    items={[
                        {key: 'params', label: tx('请求参数'), children: requestEditor('params')},
                        {key: 'headers', label: tx('请求头'), children: requestEditor('headers')},
                        {
                            key: 'result',
                            label: tx('测试结果'),
                            children: (
                                <CodeEditor
                                    key="result"
                                    {...editorProps}
                                    value={result?.status === 'success' ? result.value : ''}
                                    placeholder={result?.status === 'loading' ? tx('测试中…') :
                                        result?.status === 'failed' ? tx('请求测试失败') : tx('未测试')}
                                    readOnly
                                />
                            ),
                        },
                    ]}
                />
            </div>
            <footer className={styles.actions}>
                <Button type="default" className={styles.test} loading={result?.status === 'loading'}
                        icon={<IconPlay size={18}/>} onClick={test}>
                    {tx('测试')}
                </Button>
                <Button type="default" onClick={close}>{tx('取消')}</Button>
                <Button type="primary" onClick={saveItem}>{currentItem.id ? tx('保存') : tx('创建')}</Button>
            </footer>
        </Dialog>
    );
});

export default ApiEditPanel;
