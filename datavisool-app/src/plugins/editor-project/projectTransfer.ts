/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {getContext} from '@/visloom/index.ts';
import type {GlobalModalOptions, GlobalModalService} from '@datavisool/sdk/plugin/contracts/globalModal';
import {createElement, useState} from "react";
import {CheckBox, Input} from "@datavisool/ui";
import ProjectUtil from "@/util/ProjectUtil.ts";
import ProjectDataCodecUtil from "@/util/ProjectDataCodecUtil.ts";
import {showProjectImportSuccess} from "./ProjectImportResult.ts";
import ExportRiskUtil from "@/util/ExportRiskUtil.ts";
import ExportSecretUtil, {ExportSecretMode} from "@/util/ExportSecretUtil.ts";
import {EncryptResult, HybridCryptoUtil} from "@/util/HybridCryptoUtil.ts";
import {LocalizedText} from '@/i18n/LocalizedText.tsx';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {ExportRiskWarning} from '@/util/ExportRiskUtil.ts';

import type {DesignerProjectSnapshot} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import type {QueueProjectWrite} from './projectActions.ts';
import {getBaseApi} from '@/api/engineering/BaseApi.ts';

const liveText = (source: string, values?: Record<string, string | number>) =>
    createElement(LocalizedText, {source, values});

function confirmTransfer<T>(
    globalModal: GlobalModalService,
    signal: AbortSignal,
    cancelled: T,
    createConfig: (finish: (result: T) => void) => GlobalModalOptions,
): Promise<T> {
    if (signal.aborted) return Promise.resolve(cancelled);
    return new Promise<T>(resolve => {
        let key: string | undefined;
        const abort = () => {
            if (key !== undefined) globalModal.destroy(key);
            finish(cancelled);
        };
        const finish = (result: T) => {
            signal.removeEventListener('abort', abort);
            resolve(result);
        };
        key = globalModal.confirm({
            ...createConfig(finish),
            afterClose: () => finish(cancelled),
        });
        signal.addEventListener('abort', abort, {once: true});
    });
}

export async function exportProject(
    globalModal: GlobalModalService,
    globalMessage: GlobalMessageService,
    snapshot: DesignerProjectSnapshot,
    remoteComponentPaths: Readonly<Record<string, string>>,
    signal: AbortSignal,
) {
    const progress = globalMessage.open({
        type: 'loading',
        content: liveText('正在导出项目数据，需要一些时间，请耐心等候...'),
        duration: 0,
    });
    try {
        const dependency = await ProjectUtil.calculateProjectGraphDependency(snapshot.id, snapshot.data, {
            entryProjectName: snapshot.name,
            remoteComponentPaths,
            loadProjectMeta: id => getBaseApi().getProjectMeta(id, {signal}),
        });
        if (signal.aborted) return;
        const projects = dependency.projects.map(item => ({
            ...item,
            projectJson: ProjectDataCodecUtil.compressIfBeneficial(item.projectJson),
        }));
        const packageEncryptionRequired = dependency.commonApiIds.length > 0 || dependency.databaseIds.length > 0;
        const exportOptions = await confirmExportSecretOptions(globalModal, packageEncryptionRequired, signal);
        if (!exportOptions || signal.aborted) return;

        const riskWarnings = [
            ...(await collectCommonApiExportRiskWarnings(dependency.commonApiIds, signal)),
            ...(await collectDatabaseExportRiskWarnings(dependency.databaseIds, signal)),
        ];
        if (signal.aborted || !(await confirmExportRiskWarnings(globalModal, riskWarnings, exportOptions.secretMode, signal))) return;
        if (signal.aborted) return;

        const blob = await getContext().get('backendRequest').post<Blob | null>('/api/export/exportProject', {
            ...dependency,
            projects,
            projectJson: projects.find(item => item.isEntry)?.projectJson,
            ...exportOptions,
        }, {signal});
        if (signal.aborted || !blob) return;
        const url = URL.createObjectURL(blob);
        try {
            const link = document.createElement('a');
            link.href = url;
            link.download = `${dependency.name}.zip`;
            link.click();
        } finally {
            URL.revokeObjectURL(url);
        }
        globalMessage.success(liveText('项目数据导出成功'));
    } finally {
        if (progress !== undefined) globalMessage.destroy(progress);
    }
}

const confirmExportSecretOptions = (globalModal: GlobalModalService, packageEncryptionRequired: boolean, signal: AbortSignal) => {
    return confirmTransfer<ReturnType<typeof ExportSecretUtil.buildExportSecretPayload> | null>(globalModal, signal, null, finish => {
        let formValues = {encryptPackage: true, secretPassphrase: '', confirmSecretPassphrase: ''};
        let setFormErrors: ((errors: { secretPassphraseErrors: string[], confirmSecretPassphraseErrors: string[] }) => void) | null = null;

        return {
            title: liveText('导出选项'),
            okText: liveText('下一步'),
            cancelText: liveText('取消'),
            icon: null,
            content: createElement(() => {
                const uiTranslate = useDataVisoolUITranslate();
                const [values, setValues] = useState(formValues);
                const [errors, setErrors] = useState({secretPassphraseErrors: [] as string[], confirmSecretPassphraseErrors: [] as string[]});
                setFormErrors = setErrors;
                const updateValues = (next: typeof formValues) => {
                    formValues = next;
                    setValues(next);
                };

                return createElement('div', {
                    style: {display: 'grid', gap: '12px', marginTop: '16px'}
                }, [
                    createElement(CheckBox, {
                        key: 'encryptPackage',
                        value: values.encryptPackage,
                        disabled: packageEncryptionRequired,
                        helperText: packageEncryptionRequired ? liveText('当前项目包含公共 API 或数据库，必须启用整包加密') : undefined,
                        onChange: (value: boolean) => updateValues({...values, encryptPackage: value}),
                    }, liveText('整包加密')),
                    values.encryptPackage ? createElement('div', {
                        key: 'secretFieldsContainer',
                        style: {display: 'grid', gap: '12px'}
                    }, [
                        createElement('label', {
                            key: 'secretPassphrase',
                            style: {display: 'grid', gap: '8px'}
                        }, [
                            createElement('span', {key: 'label'}, liveText('导出口令')),
                            createElement(Input, {
                            key: 'input',
                            type: 'password',
                            value: values.secretPassphrase,
                            placeholder: uiTranslate('请输入导出口令'),
                            autoComplete: 'new-password',
                            status: errors.secretPassphraseErrors.length > 0 ? 'error' : 'default',
                            onChange: (value: string) => updateValues({...values, secretPassphrase: value}),
                        }),
                            errors.secretPassphraseErrors.length > 0 ? createElement('span', {
                                key: 'error',
                                style: {color: '#ff8f8f', fontSize: 12}
                            }, errors.secretPassphraseErrors.map((error, index) => createElement(LocalizedText, {key: index, source: error}))) : null,
                        ]),
                        createElement('label', {
                            key: 'confirmSecretPassphrase',
                            style: {display: 'grid', gap: '8px'}
                        }, [
                            createElement('span', {key: 'label'}, liveText('确认口令')),
                            createElement(Input, {
                            key: 'input',
                            type: 'password',
                            value: values.confirmSecretPassphrase,
                            placeholder: uiTranslate('请再次输入导出口令'),
                            autoComplete: 'new-password',
                            status: errors.confirmSecretPassphraseErrors.length > 0 ? 'error' : 'default',
                            onChange: (value: string) => updateValues({...values, confirmSecretPassphrase: value}),
                        }),
                            errors.confirmSecretPassphraseErrors.length > 0 ? createElement('span', {
                                key: 'error',
                                style: {color: '#ff8f8f', fontSize: 12}
                            }, errors.confirmSecretPassphraseErrors.map((error, index) => createElement(LocalizedText, {key: index, source: error}))) : null,
                        ])
                    ]) : null,
                    createElement('div', {
                        key: 'hint',
                        style: {color: 'rgba(255,255,255,0.65)', lineHeight: '22px'}
                    }, liveText('启用后将按桌面端兼容格式加密整个项目包'))
                ]);
            }),
            onOk: async () => {
                const encryptPackage = packageEncryptionRequired || formValues.encryptPackage;
                const validationResult = ExportSecretUtil.validateExportSecretForm({...formValues, encryptPackage});
                setFormErrors?.(validationResult);
                if (validationResult.secretPassphraseErrors.length > 0 || validationResult.confirmSecretPassphraseErrors.length > 0)
                    return Promise.reject(new Error('export secret form validation failed'));

                finish(ExportSecretUtil.buildExportSecretPayload(encryptPackage, formValues.secretPassphrase ?? ''));
                return true;
            },
        };
    });
}

const collectCommonApiExportRiskWarnings = async (commonApiIds: string[], signal: AbortSignal): Promise<ExportRiskWarning[]> => {
    if (commonApiIds.length === 0)
        return [];

    const definitions = await Promise.all(commonApiIds.map(async (id) => {
        try {
            const response = await getContext().get('backendRequest').get<any>(`/api/commonApi/getCommonApi/${id}`, {signal});
            if (!response)
                return null;
            return {
                id,
                name: response.name,
                headers: response.headers,
            };
        } catch {
            return null;
        }
    }));

    return ExportRiskUtil.buildCommonApiHeaderRiskWarnings(definitions.filter(item => item != null));
}

const collectDatabaseExportRiskWarnings = async (databaseIds: string[], signal: AbortSignal): Promise<ExportRiskWarning[]> => {
    if (databaseIds.length === 0)
        return [];

    const clientKey = HybridCryptoUtil.getClientPublicKey();
    const definitions = await Promise.all(databaseIds.map(async (id) => {
        try {
            const response = await getContext().get('backendRequest').post<EncryptResult>('/api/commonDatabase/get', {id, key: clientKey}, {signal});
            if (!response)
                return null;
            const decrypted = HybridCryptoUtil.decryptResponse(response);
            const data = JSON.parse(decrypted as string);
            return {
                id,
                name: data.name,
                password: data.password,
            };
        } catch {
            return null;
        }
    }));

    return ExportRiskUtil.buildDatabasePasswordRiskWarnings(definitions.filter(item => item != null));
}

const ExportRiskWarningContent = ({warnings, secretMode}: {warnings: ExportRiskWarning[]; secretMode: ExportSecretMode}) => {
    const uiTranslate = useDataVisoolUITranslate();
    const lines = warnings.map(warning => {
        if (warning.kind === 'common-api-header')
            return uiTranslate('公共 API「{name}」包含敏感请求头：{headers}', {
                name: warning.name ?? uiTranslate('未命名公共API'),
                headers: warning.headerKeys.join(', '),
            });
        return uiTranslate('数据库「{name}」包含连接密码', {
            name: warning.name ?? uiTranslate('未命名数据库'),
        });
    });
    const tail = secretMode === 'passphrase-v1'
        ? uiTranslate('继续导出将把这些敏感信息放入整体加密的项目包。')
        : uiTranslate('继续导出将把这些敏感信息一并打包。');
    return createElement('div', {style: {whiteSpace: 'pre-wrap'}}, [
        createElement('div', {key: 'title'}, uiTranslate('检测到导出内容中包含敏感数据：')),
        ...lines.map((line, index) => createElement('div', {key: index}, `- ${line}`)),
        createElement('div', {key: 'tail', style: {marginTop: 12}}, tail),
    ]);
};

const confirmExportRiskWarnings = (globalModal: GlobalModalService, warnings: ExportRiskWarning[], secretMode: ExportSecretMode, signal: AbortSignal) => {
    if (!warnings.length) return Promise.resolve(true);
    return confirmTransfer(globalModal, signal, false, finish => ({
        title: liveText('导出风险提示'),
        content: createElement(ExportRiskWarningContent, {warnings, secretMode}),
        okText: liveText('继续导出'),
        cancelText: liveText('取消'),
        onOk: () => finish(true),
    }));
};

const requestImportSecretPassphrase = (globalModal: GlobalModalService, signal: AbortSignal) => {
    return confirmTransfer<string | null>(globalModal, signal, null, finish => {
        let secretPassphrase = '';
        return {
            title: liveText('导入项目'),
            okText: liveText('开始导入'),
            cancelText: liveText('取消'),
            icon: null,
            content: createElement(() => {
                const uiTranslate = useDataVisoolUITranslate();
                return createElement('div', {style: {marginTop: '16px'}}, [
                    createElement('label', {
                        key: 'secretPassphrase',
                        style: {display: 'grid', gap: '8px', marginBottom: '12px'}
                    }, [
                        createElement('span', {key: 'label'}, liveText('导入口令（选填）')),
                        createElement(Input, {
                            key: 'input',
                            type: 'password',
                            placeholder: uiTranslate('若项目包已加密或包含加密数据源，请输入导入口令'),
                            autoComplete: 'new-password',
                            onChange: (value: string) => {
                                secretPassphrase = value;
                            },
                        })
                    ]),
                    createElement('div', {
                        key: 'hint',
                        style: {color: 'rgba(255,255,255,0.65)', lineHeight: '22px'}
                    }, liveText('明文包可直接留空；若项目包已加密或包含加密数据源，则需要填写正确的导入口令。'))
                ]);
            }),
            onOk: async () => {
                finish(secretPassphrase.trim());
                return true;
            },
        };
    });
}

function selectProjectPackage(signal: AbortSignal): Promise<File | undefined> {
    if (signal.aborted) return Promise.resolve(undefined);
    return new Promise<File | undefined>((resolve, reject) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.zip';
        const cleanup = () => {
            input.onchange = null;
            input.oncancel = null;
            signal.removeEventListener('abort', cancel);
        };
        const finish = (file?: File) => {
            cleanup();
            resolve(file);
        };
        const cancel = () => finish();
        input.onchange = () => finish(input.files?.[0]);
        input.oncancel = cancel;
        signal.addEventListener('abort', cancel, {once: true});
        try {
            input.click();
        } catch (error) {
            cleanup();
            reject(error);
        }
    });
}

export async function importProject(globalModal: GlobalModalService, globalMessage: GlobalMessageService, projectId: string, signal: AbortSignal, enqueue: QueueProjectWrite, onImported: () => void) {
    const file = await selectProjectPackage(signal);
    if (!file || signal.aborted) return;
    const secretPassphrase = await requestImportSecretPassphrase(globalModal, signal);
    if (secretPassphrase === null || signal.aborted) return;

    const formData = new FormData();
    formData.append('file', file);
    formData.append('projectId', projectId);
    formData.append('secretPassphrase', secretPassphrase);
    let importNotice = '';
    const imported = await enqueue(async () => {
        if (signal.aborted) return;
        const applied = await getContext().get('backendRequest').upload<boolean>('/api/import/importProject', formData, {
            loadingText: '正在导入项目数据...',
            onSuccess: response => {
                if (response.msg !== '操作成功') importNotice = response.msg || '';
            },
        });
        if (applied) onImported();
        return applied;
    });
    if (imported && !signal.aborted) await showProjectImportSuccess(globalModal, globalMessage, importNotice, signal);
}
