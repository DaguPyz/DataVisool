/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {getContext} from '@/visloom/index.ts';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {LocalizedText} from "@datavisool/ui/basic";
import {type ReactNode, useRef, useState} from "react";
import {observer} from "mobx-react";
import {IconApi, IconCube, IconChevronDown, IconHelp, IconLightbulb, IconLink, IconPlayCircle, IconPlus, IconText} from "@datavisool/icons";
import {Button, CodeEditor, Dialog, Input, Select} from "@datavisool/ui";
import type {ApiManagementStore} from "./ApiManagementStore.ts";
import type {LocaleCode} from "@datavisool/sdk/plugin/contracts/i18n";
import {requestExternalData} from '@/util/requestExternalData.ts';
import DataUtil from "@/util/DataUtil.ts";
import styles from "./ApiManagement.module.less";

const methodOptions = [
    {label: "GET", value: "GET"},
    {label: "POST", value: "POST"},
];

const FieldRow = ({
    label,
    help,
    children,
}: {
    label: string;
    help?: boolean;
    children: ReactNode;
}) => (
    <div className={styles.apiModalRow}>
        <div className={styles.apiModalLabel}>
            <span>{label}</span>
            {help ? <IconHelp size={18} className={styles.apiModalHelpIcon} /> : null}
        </div>
        <div className={styles.apiModalControlSlot}>{children}</div>
    </div>
);

const ApiEditPanel = observer(({store: apiManagementStore, translate: tx}: {
    store: ApiManagementStore;
    translate: (source: string) => string;
    locale: LocaleCode;
}) => {
    const globalMessage = getContext().get(globalMessageKey);
    const testResultRef = useRef("");
    const [count, setCount] = useState(0);

    const {currentItem, modalVisible, setCurrentItem, saveItem, setModalVisible} = apiManagementStore;
    const nameValue = currentItem?.name ?? "";
    const isEdit = Boolean(currentItem?.id);

    const close = () => {
        testResultRef.current = "";
        setModalVisible(false);
    };

    const updateItem = (data: Partial<typeof currentItem>) => {
        setCurrentItem({...currentItem, ...data});
    };

    const test = async () => {
        const {url, params, headers, method = "GET"} = currentItem;
        if (!url) {
            globalMessage.warning(<LocalizedText source="请输入URL"/>);
            return;
        }
        const paramsObj = await DataUtil.resolveParams(params);
        const headersObj = await DataUtil.resolveHeaders(headers);
        const response = await requestExternalData(url, method, headersObj, paramsObj);
        if (response !== null) {
            testResultRef.current = JSON.stringify(response, null, 2);
            setCount(count + 1);
        }
    };

    const submit = () => {
        saveItem();
    };

    return (
        <Dialog
            open={modalVisible}
            onClose={close}
            mask
            maskClosable={false}
            centered
            hideHeader
            width="60vw"
            height="80vh"
            className={styles.apiEditDialog}
            bodyClassName={styles.apiEditDialogBody}
        >
            <header className={styles.apiModalHeader}>
                <span className={styles.apiModalHeaderIcon} aria-hidden="true">
                    <IconApi size={28} />
                </span>
                <div className={styles.apiModalTitleBlock}>
                    <h2>{isEdit ? tx("编辑 API") : tx("新建 API")}</h2>
                    <p>{tx("创建一个新的 API 接口，快速连接服务与应用")}</p>
                </div>
            </header>

            <div className={styles.apiModalContent}>
                <div className={styles.apiModalForm}>
                    <FieldRow label={tx("名称")}>
                        <Input
                            value={nameValue}
                            onChange={(value) => updateItem({name: value})}
                            prefix={<IconText size={22} />}
                            suffix={<span className={styles.apiInputCount}>{`${nameValue.length}/100`}</span>}
                            maxLength={100}
                            placeholder={tx("请输入 API 名称")}
                            controlClassName={styles.apiModalInput}
                        />
                    </FieldRow>

                    <FieldRow label="URL">
                        <Input
                            value={currentItem?.url ?? ""}
                            onChange={(value) => updateItem({url: value})}
                            prefix={<IconLink size={24} />}
                            suffix={<span className={styles.apiUrlExample}>{tx("例如：https://api.example.com/v1/chat")}</span>}
                            placeholder={tx("请输入完整的请求 URL")}
                            controlClassName={styles.apiModalInput}
                        />
                    </FieldRow>

                    <FieldRow label={tx("类型")}>
                        <Select
                            value={currentItem?.method ?? ""}
                            onChange={(value) => updateItem({method: String(value)})}
                            options={methodOptions}
                            placeholder={tx("选择 API 类型")}
                            prefix={<IconCube size={24} />}
                            suffixIcon={<IconChevronDown size={18} />}
                            block
                            controlClassName={styles.apiModalSelect}
                            panelClassName={styles.apiModalSelectPanel}
                        />
                    </FieldRow>

                    <FieldRow label={tx("请求头")} help>
                        <CodeEditor
                            key={`headers-${modalVisible}`}
                            value={currentItem?.headers ?? "{}"}
                            onChange={(value) => updateItem({headers: value})}
                            language="json"
                            fullScreen
                            height={102}
                            controlClassName={styles.apiModalCodeEditor}
                        />
                    </FieldRow>

                    <FieldRow label={tx("请求参数")} help>
                        <CodeEditor
                            key={`params-${modalVisible}`}
                            value={currentItem?.params ?? "{}"}
                            onChange={(value) => updateItem({params: value})}
                            language="json"
                            fullScreen
                            height={102}
                            controlClassName={styles.apiModalCodeEditor}
                        />
                    </FieldRow>

                    <FieldRow label={tx("测试结果")} help>
                        <CodeEditor
                            key={`result-${count}-${modalVisible}`}
                            value={testResultRef.current}
                            language="json"
                            readonly
                            fullScreen
                            height={160}
                            controlClassName={`${styles.apiModalCodeEditor} ${styles.apiModalResultEditor}`}
                        />
                    </FieldRow>
                </div>
            </div>

            <footer className={styles.apiModalFooter}>
                <div className={styles.apiModalTipIcon} aria-hidden="true">
                    <IconLightbulb size={24} />
                </div>
                <div className={styles.apiModalTipCopy}>
                    <strong>{tx("温馨提示")}</strong>
                    <span>{tx("您可以先点击「测试」按钮，验证接口是否正确，再保存创建。")}</span>
                </div>
                <div className={styles.apiModalActions}>
                    <Button className={styles.apiCancelButton} type="default" onClick={close}>
                    {tx("取消")}
                    </Button>
                    <Button className={styles.apiTestButton} type="default" icon={<IconPlayCircle size={23} />} onClick={test}>
                    {tx("测试")}
                    </Button>
                    <Button className={styles.apiCreateButton} type="primary" icon={<IconPlus size={24} />} onClick={submit}>
                {isEdit ? tx("保存") : tx("创建")}
                    </Button>
                </div>
            </footer>
        </Dialog>
    );
});

export default ApiEditPanel;
