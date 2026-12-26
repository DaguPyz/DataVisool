/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {LocaleCode} from '@datavisool/sdk/plugin/contracts/i18n';

export type SetupStatus = {
    readonly status: 'ready' | 'setup_required' | 'initializing' | 'startup_failed';
    readonly stage?: string;
    readonly error?: string;
    readonly detail?: string;
};

export class SetupApiError extends Error {
    constructor(readonly code: string, readonly detail?: string) {
        super(code);
    }
}

export async function readSetupStatus(signal?: AbortSignal): Promise<SetupStatus> {
    try {
        const timeout = AbortSignal.timeout(5000);
        const response = await fetch('/api/setup/status', {cache: 'no-store',
            signal: signal ? AbortSignal.any([signal, timeout]) : timeout});
        const result: SetupStatus = await response.json();
        if (result?.status === 'startup_failed') {
            throw new SetupApiError(result.error ?? 'service_startup_failed', result.detail);
        }
        if (response.ok && ['ready', 'setup_required', 'initializing'].includes(result?.status)) return result;
    } catch (error) {
        if (error instanceof SetupApiError) throw error;
    }
    throw new SetupApiError('status_unavailable');
}

const errors: Record<string, readonly [string, string]> = {
    invalid_configuration: ['无法读取部署配置，请检查 config/application.yml。', 'Could not read the deployment configuration. Check config/application.yml.'],
    database_startup_failed: ['无法连接已配置的数据库，请检查连接配置和数据库状态。', 'Could not reach the configured database. Check the connection settings and database.'],
    initial_admin_required: ['空库需要设置初始管理员密码。请检查 DATAVISOOL_ADMIN_PASSWORD。', 'An empty database needs an initial administrator password. Check DATAVISOOL_ADMIN_PASSWORD.'],
    service_startup_failed: ['正式服务启动失败，请查看服务日志。', 'The application failed to start. Check the server logs.'],
    configuration_write_failed: ['无法保存 config/application.yml，请检查配置目录是否可写。', 'Could not save config/application.yml. Check that the config directory is writable.'],
    invalid_database_type: ['请选择数据库类型。', 'Choose a database type.'],
    invalid_host: ['请输入有效的数据库主机名或 IP 地址。', 'Enter a valid database hostname or IP address.'],
    invalid_port: ['端口须为 1 到 65535 之间的整数。', 'Enter a port from 1 to 65535.'],
    invalid_database_name: ['请输入数据库名称。', 'Enter the database name.'],
    invalid_database_user: ['请输入数据库用户名。', 'Enter the database username.'],
    database_not_found: ['目标数据库不存在，请先创建数据库。', 'Create the target database before continuing.'],
    database_access_denied: ['数据库拒绝访问，请检查用户名、密码和权限。', 'Access denied. Check the database username, password and permissions.'],
    invalid_database_schema: ['请将 SQL Server 账号的默认架构设为 dbo。', 'Set the SQL Server user’s default schema to dbo.'],
    database_open_failed: ['无法打开数据库，请检查库名和账号权限。', 'Could not open the database. Check its name and permissions.'],
    database_tls_failed: ['加密连接失败，请检查数据库证书和主机名。', 'TLS connection failed. Check the database certificate and hostname.'],
    database_unreachable: ['连接数据库失败，请检查主机、端口和数据库状态。', 'Could not connect. Check the hostname, port and database.'],
    incompatible_database: ['请选择空数据库或已有的 DataVisool 数据库。', 'Use an empty database or an existing DataVisool database.'],
    missing_migration_scripts: ['当前版本缺少所选数据库类型的初始化脚本。', 'This version has no initialization scripts for the selected database type.'],
    invalid_admin_password: ['管理员密码至少 8 个字符且最多 72 个 UTF-8 字节。', 'Use at least 8 characters and at most 72 UTF-8 bytes for the administrator password.'],
    setup_unavailable: ['应用正在初始化或已完成设置，请重新加载页面查看状态。', 'Setup is in progress or complete. Reload the page to check its status.'],
    invalid_request: ['无法读取设置，请检查填写内容后重试。', 'Could not read the settings. Check the fields and try again.'],
};

export function describeSetupError(error: unknown, locale: LocaleCode): string {
    const chinese = locale === 'zh-CN';
    if (error instanceof SetupApiError) {
        if (error.code === 'missing_environment_variable' && error.detail) {
            return chinese ? `缺少环境变量 ${error.detail}，请在 Java 进程的环境中设置。`
                : `Set the missing environment variable ${error.detail} in the Java process environment.`;
        }
        const message = errors[error.code];
        if (message) return message[chinese ? 0 : 1];
    }
    return chinese ? '无法获取应用状态，请重新加载页面后重试。' : 'Could not check the application status. Reload the page to try again.';
}
