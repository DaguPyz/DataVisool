/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, useState} from 'react';
import {CheckBox, Input} from '@datavisool/ui';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import type {EditorProjectExportRequest} from '@datavisool/sdk/plugin/contracts/editorProject';
import type {GlobalMessageService} from '@datavisool/sdk/plugin/contracts/globalMessage';
import type {GlobalModalService} from '@datavisool/sdk/plugin/contracts/globalModal';
import {BaseApi} from '@/api/engineering/BaseApi.ts';
import {LocalizedText} from '@/i18n/LocalizedText.tsx';
import {confirmUntilAborted} from '@/shared/feedback/confirmUntilAborted.ts';
import {type EncryptResult, HybridCryptoUtil} from '@/util/HybridCryptoUtil.ts';
import ProjectDataCodecUtil from '@/util/ProjectDataCodecUtil.ts';
import ProjectUtil from '@/util/ProjectUtil.ts';
import ExportRiskUtil, {type ExportRiskWarning} from './ExportRiskUtil.ts';
import ExportSecretUtil, {type ExportSecretMode} from './ExportSecretUtil.ts';

const liveText = (source: string) => createElement(LocalizedText, {source});

export async function exportProjectPackage(
    globalModal: GlobalModalService,
    globalMessage: GlobalMessageService,
    backendRequest: BackendRequestService,
    {snapshot, remoteComponentPaths}: EditorProjectExportRequest,
    signal: AbortSignal,
) {
    const progress = globalMessage.open({
        type: 'loading',
        content: liveText('正在导出项目数据，需要一些时间，请耐心等候...'),
        duration: 0,
    });
    try {
        const api = new BaseApi(backendRequest);
        const dependency = await ProjectUtil.calculateProjectGraphDependency(snapshot.id, snapshot.data, {
            entryProjectName: snapshot.name,
            remoteComponentPaths,
            loadProjectMeta: id => api.getProjectMeta(id, {signal}),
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
            ...(await collectCommonApiExportRiskWarnings(backendRequest, dependency.commonApiIds, signal)),
            ...(await collectDatabaseExportRiskWarnings(backendRequest, dependency.databaseIds, signal)),
        ];
        if (signal.aborted || !(await confirmExportRiskWarnings(globalModal, riskWarnings, exportOptions.secretMode, signal))) return;
        if (signal.aborted) return;

        const blob = await backendRequest.post<Blob | null>('/api/export/exportProject', {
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
    return confirmUntilAborted<ReturnType<typeof ExportSecretUtil.buildExportSecretPayload> | null>(globalModal, signal, null, finish => {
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

const collectCommonApiExportRiskWarnings = async (backendRequest: BackendRequestService, commonApiIds: string[], signal: AbortSignal): Promise<ExportRiskWarning[]> => {
    if (commonApiIds.length === 0)
        return [];

    const definitions = await Promise.all(commonApiIds.map(async (id) => {
        try {
            const response = await backendRequest.get<any>(`/api/commonApi/getCommonApi/${id}`, {signal});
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

const collectDatabaseExportRiskWarnings = async (backendRequest: BackendRequestService, databaseIds: string[], signal: AbortSignal): Promise<ExportRiskWarning[]> => {
    if (databaseIds.length === 0)
        return [];

    const clientKey = HybridCryptoUtil.getClientPublicKey();
    const definitions = await Promise.all(databaseIds.map(async (id) => {
        try {
            const response = await backendRequest.post<EncryptResult>('/api/commonDatabase/get', {id, key: clientKey}, {signal});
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
    return confirmUntilAborted(globalModal, signal, false, finish => ({
        title: liveText('导出风险提示'),
        content: createElement(ExportRiskWarningContent, {warnings, secretMode}),
        okText: liveText('继续导出'),
        cancelText: liveText('取消'),
        onOk: () => finish(true),
    }));
};
