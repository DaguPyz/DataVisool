/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useId, useRef, useState, type FormEvent, type ReactNode} from "react";
import {Button, Dialog, Input, Select, Switch, TextArea} from "@datavisool/ui";
import {IconChevronRight, IconDatabase, IconEye, IconEyeOff, IconShield, IconWarning} from "@datavisool/icons";
import type {IDataSource} from "@/api/DatabaseTypes.ts";
import "./DataBasePanel.less";

const databaseTypeOptions = [
    {label: 'MySQL', value: 'MySQL'},
    {label: 'PostgresSQL', value: 'PostgresSQL'},
    {label: 'Oracle', value: 'Oracle'},
    {label: 'SQLServer', value: 'SQLServer'},
];

type FormErrors = Partial<Record<keyof IDataSource, string>>;

function validate(values: IDataSource): FormErrors {
    const errors: FormErrors = {};
    if (!values.name?.trim()) errors.name = "请输入数据库显示名称";
    if (!values.type) errors.type = "请选择数据库类型";
    if (!values.ip) errors.ip = "请输入IP/域名";
    const port = Number(values.port);
    if (!values.port) errors.port = "请输入端口";
    else if (!Number.isInteger(port) || port < 1 || port > 65535) errors.port = "端口必须为 1 到 65535 的整数";
    if (!values.databaseName) errors.databaseName = "请输入数据库名称";
    if (!values.username) errors.username = "请输入用户名";
    if (!values.password) errors.password = "请输入密码";
    return errors;
}

interface FieldProps {
    htmlFor: string;
    label: string;
    error?: string;
    children: ReactNode;
}

function Field({htmlFor, label, error, children}: FieldProps) {
    return (
        <div className={error ? "datasource-form-field datasource-form-field-invalid" : "datasource-form-field"}>
            <label htmlFor={htmlFor}>{label}</label>
            <div className="datasource-form-control">
                {children}
                {error && <div role="alert" className="datasource-form-error">{error}</div>}
            </div>
        </div>
    );
}

interface DataBasePanelProps {
    translate: (source: string) => string;
    submitting: boolean;
    onClose: () => void;
    onSubmitted: (data: IDataSource) => void;
    data: IDataSource;
}

export default function DataBasePanel({data, submitting, onClose, onSubmitted, translate: tx}: DataBasePanelProps) {
    const id = useId();
    const riskNotice = useRef<HTMLDivElement>(null);
    const [values, setValues] = useState<IDataSource>(() => ({url: "", des: "", allowSqlScript: false, ...data}));
    const [errors, setErrors] = useState<FormErrors>({});
    const [passwordVisible, setPasswordVisible] = useState(false);

    function update<K extends keyof IDataSource>(key: K, value: IDataSource[K]) {
        setValues(previous => ({...previous, [key]: value}));
        if (errors[key]) setErrors(previous => ({...previous, [key]: undefined}));
    }

    const field = (key: keyof IDataSource, label: string) => ({
        htmlFor: id + key,
        label: tx(label),
        error: errors[key] && tx(errors[key]),
    });

    const input = (key: 'name' | 'ip' | 'port' | 'databaseName' | 'username' | 'password' | 'url', placeholder: string) => ({
        id: id + key,
        value: values[key] ?? "",
        onChange: (value: string) => update(key, value),
        placeholder: tx(placeholder),
        required: key !== 'url',
    });

    const close = () => {
        if (!submitting) onClose();
    };

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (submitting) return;
        const nextErrors = validate(values);
        setErrors(nextErrors);
        const firstError = Object.keys(nextErrors)[0];
        if (firstError) {
            document.getElementById(id + firstError)?.focus();
            return;
        }
        onSubmitted({...values, port: String(Number(values.port)), allowSqlScript: Boolean(values.allowSqlScript)});
    };

    return (
        <Dialog className="datasource-panel" title={tx(data.id ? "编辑数据库连接" : "创建数据库连接")}
                width={668} mask centered showClose onClose={close}>
            <form className="datasource-form" onSubmit={submit} noValidate>
                <div className="datasource-panel-content">
                    <div className="datasource-fields">
                        <Field {...field("name", "连接名称")}>
                            <Input {...input("name", "请输入数据库显示名称")} autoFocus/>
                        </Field>
                        <Field {...field("type", "数据库类型")}>
                            <Select id={id + "type"} value={values.type ?? ""} options={databaseTypeOptions}
                                    onChange={value => update("type", String(value ?? ""))}
                                    placeholder={tx("请选择数据库类型")} required allowClear block
                                    controlClassName="datasource-select" prefix={<IconDatabase size={18}/>}/>
                        </Field>
                    </div>

                    <div className="datasource-fields">
                        <div className="datasource-address">
                            <Field {...field("ip", "IP / 域名")}>
                                <Input {...input("ip", "请输入 IP / 域名")}/>
                            </Field>
                            <Field {...field("port", "端口")}>
                                <Input {...input("port", "请输入端口")} type="number" inputMode="numeric"/>
                            </Field>
                        </div>
                        <Field {...field("databaseName", "数据库名")}>
                            <Input {...input("databaseName", "请输入数据库名称")}/>
                        </Field>
                        <Field {...field("username", "用户名")}>
                            <Input {...input("username", "请输入用户名")} autoComplete="off"/>
                        </Field>
                        <Field {...field("password", "密码")}>
                            <Input {...input("password", "请输入密码")} type={passwordVisible ? "text" : "password"}
                                   autoComplete="new-password" suffix={
                                <button type="button" className="datasource-password-toggle"
                                        aria-label={tx(passwordVisible ? "隐藏密码" : "显示密码")}
                                        onMouseDown={event => event.preventDefault()}
                                        onClick={() => setPasswordVisible(visible => !visible)}>
                                    {passwordVisible ? <IconEye size={17}/> : <IconEyeOff size={17}/>}
                                </button>
                            }/>
                        </Field>
                    </div>

                    <details className="datasource-options" onToggle={event => {
                        if (event.currentTarget.open) event.currentTarget.scrollIntoView({block: "nearest"});
                    }}>
                        <summary>
                            <IconChevronRight size={17}/>
                            {tx("更多设置")}
                            <span>{tx("连接 URL、描述")}</span>
                        </summary>
                        <div className="datasource-fields">
                            <Field {...field("url", "连接 URL")}>
                                <Input {...input("url", "请输入 URL（可选）")}/>
                            </Field>
                            <Field {...field("des", "描述")}>
                                <TextArea id={id + "des"} value={values.des ?? ""} rows={3} maxLength={500}
                                          placeholder={tx("请输入描述信息...")} onChange={value => update("des", value)}/>
                                <div className="datasource-description-count">{values.des?.length ?? 0} / 500</div>
                            </Field>
                        </div>
                    </details>

                    <div className="datasource-permission">
                        <label htmlFor={id + "allowSqlScript"}>
                            <IconShield size={19}/>
                            {tx("允许执行存储过程、函数和 SQL 脚本")}
                        </label>
                        <Switch id={id + "allowSqlScript"} switchSize="sm" value={!!values.allowSqlScript}
                                onChange={enabled => {
                                    update("allowSqlScript", enabled);
                                    if (enabled) requestAnimationFrame(() => riskNotice.current?.scrollIntoView({block: "nearest"}));
                                }}/>
                    </div>
                    {values.allowSqlScript && (
                        <div ref={riskNotice} className="datasource-script-risk" role="alert">
                            <IconWarning size={18}/>
                            <div>
                                <strong>{tx("高风险操作")}</strong>
                                <p>{tx("开启后，该数据源允许执行存储过程、函数以及非查询 SQL。脚本可能修改、删除或锁定数据库数据，请只对可信数据库开启。")}</p>
                            </div>
                        </div>
                    )}
                </div>
                <div className="datasource-panel-actions">
                    <Button type="default" onClick={close} disabled={submitting}>{tx("取消")}</Button>
                    <Button type="primary" htmlType="submit" loading={submitting}>
                        {tx(data.id ? "保存修改" : "创建连接")}
                    </Button>
                </div>
            </form>
        </Dialog>
    );
}
