/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {type FormEvent, type ReactNode, useEffect, useRef, useState} from 'react';
import {IconArrowLeft, IconArrowRight, IconCheck, IconLink} from '@datavisool/icons';
import type {I18nService} from '@datavisool/sdk/plugin/contracts/i18n';
import logo from '@/shared/assets/datavisool-logo.webp';
import {copy} from './messages.ts';
import {awaitSetup, type DatabaseFields, type DatabaseKind, type DatabaseType, postSetup} from './setupClient.ts';
import {describeSetupError, SetupApiError, type SetupStatus} from './setupStatus.ts';
import './initialSetup.css';

const databaseTypes = {mysql: 'MySQL', postgresql: 'PostgreSQL', sqlserver: 'SQL Server'};
const defaultPorts = {mysql: '3306', postgresql: '5432', sqlserver: '1433'};
const languages = {'zh-CN': '简体中文', 'en-US': 'English'} as const;

function Summary({title, edit, children, onEdit}: {title: string; edit: string; children: ReactNode; onEdit: () => void}) {
    return <section className="dv-setup__summary">
        <div className="dv-setup__summary-heading">
            <h2>{title}</h2>
            <button type="button" className="dv-setup__link" aria-label={edit + ' · ' + title} onClick={onEdit}>{edit}</button>
        </div>
        <dl>{children}</dl>
    </section>;
}

function Detail({name, children}: {name: string; children: ReactNode}) {
    return <div><dt>{name}</dt><dd>{children}</dd></div>;
}

export function InitialSetup({i18n, status: entry, signal}: {i18n: I18nService; status: SetupStatus; signal: AbortSignal}) {
    const [locale, setLocale] = useState(i18n.getLocale);
    const recovering = entry.status === 'initializing';
    const [step, setStep] = useState(recovering ? 3 : 0);
    const [database, setDatabase] = useState<DatabaseFields>({
        type: 'mysql', host: '', port: defaultPorts.mysql, database: '', username: '', password: '',
    });
    const [showPassword, setShowPassword] = useState(false);
    const [adminPassword, setAdminPassword] = useState('');
    const [confirmation, setConfirmation] = useState('');
    const [adminErrors, setAdminErrors] = useState({password: false, confirmation: false});
    const [tested, setTested] = useState<DatabaseKind>();
    const [testing, setTesting] = useState(false);
    const [initializing, setInitializing] = useState(recovering);
    const [stage, setStage] = useState(entry.stage);
    const [failure, setFailure] = useState<SetupStatus | undefined>(entry.error ? entry : undefined);
    const [testError, setTestError] = useState<unknown>();
    const heading = useRef<HTMLHeadingElement>(null);
    const t = copy[locale];

    const displayError = (status: SetupStatus) => describeSetupError(
        new SetupApiError(status.error ?? 'service_startup_failed', status.detail), locale);

    async function followProgress() {
        try {
            const ready = await awaitSetup(signal, status => {
                setStage(status.stage);
                if (status.error) setFailure(status);
            });
            if (ready && !signal.aborted) window.location.replace('/login');
        } catch (error) {
            if (!signal.aborted) {
                setFailure({status: 'setup_required', error: error instanceof SetupApiError ? error.code : 'status_unavailable'});
            }
        } finally {
            if (!signal.aborted) setInitializing(false);
        }
    }

    useEffect(() => {
        if (recovering) void followProgress().then(() => {
            if (!signal.aborted) setStep(0);
        });
        // The entry status and plugin lifetime are fixed for this mount.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    function goTo(next: number) {
        setStep(next);
        requestAnimationFrame(() => heading.current?.focus());
    }

    function updateDatabase<Key extends keyof DatabaseFields>(key: Key, value: DatabaseFields[Key]) {
        setDatabase(current => key === 'type'
            ? {...current, type: value as DatabaseType, port: defaultPorts[value as DatabaseType], trustServerCertificate: undefined}
            : {...current, [key]: value, ...(key === 'host' || key === 'port' ? {trustServerCertificate: undefined} : {})});
        setTested(undefined);
        setTestError(undefined);
        setFailure(undefined);
    }

    function databasePayload() {
        return {...database, port: Number(database.port)};
    }

    async function testDatabase() {
        setTesting(true);
        setTested(undefined);
        setTestError(undefined);
        try {
            const result = await postSetup('database/test', databasePayload(), signal);
            if (result.database !== 'empty' && result.database !== 'existing') throw new SetupApiError('invalid_request');
            setTested(result.database);
        } catch (error) {
            if (!signal.aborted) setTestError(error);
        } finally {
            if (!signal.aborted) setTesting(false);
        }
    }

    function nextFromAdministrator() {
        if (tested === 'empty') {
            const passwordInvalid = !adminPassword.trim() || Array.from(adminPassword).length < 8
                || new TextEncoder().encode(adminPassword).byteLength > 72;
            const confirmationInvalid = adminPassword !== confirmation;
            setAdminErrors({password: passwordInvalid, confirmation: confirmationInvalid});
            if (passwordInvalid || confirmationInvalid) return;
        }
        goTo(3);
    }

    async function initialize() {
        setFailure(undefined);
        setInitializing(true);
        setStage('checking_database');
        try {
            await postSetup('initialize', {
                database: databasePayload(),
                ...(tested === 'empty' && {adminPassword}),
            }, signal);
        } catch (error) {
            if (!signal.aborted) {
                setInitializing(false);
                setFailure({status: 'setup_required', error: error instanceof SetupApiError ? error.code : 'status_unavailable'});
            }
            return;
        }
        await followProgress();
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (initializing || testing) return;
        if (step === 1) void testDatabase();
        else if (step === 2) nextFromAdministrator();
        else if (step === 3 && tested) void initialize();
        else if (step === 0) goTo(1);
    }

    const stageMessage = stage === 'saving_configuration' ? t.saving_configuration
        : stage === 'starting_service' ? t.starting_service : t.checking_database;
    const failureTitle = failure?.stage === 'saving_configuration' ? t.failed_config
        : failure?.stage === 'starting_service' ? t.failed_service
            : failure?.stage === 'checking_database' ? t.failed_database : t.failed;

    return <main className="dv-setup">
        <header className="dv-setup__header">
            <img src={logo} alt="DataVisool" width="32" height="32"/>
            <strong>DataVisool</strong>
            <span>{t.title}</span>
        </header>
        <section className="dv-setup__frame" aria-labelledby="setup-title">
            <ol className="dv-setup__steps" role="list" aria-label={t.title}>
                {t.nav.map((label, index) => {
                    const completed = index < step;
                    return <li key={index} aria-current={step === index ? 'step' : undefined} data-completed={completed || undefined}>
                        <span className="dv-setup__step-marker" aria-hidden={completed ? undefined : true}>
                            {completed ? <IconCheck size={14} aria-label={t.stepCompleted}/> : index + 1}
                        </span>
                        <span className="dv-setup__step-label">{label}</span>
                    </li>;
                })}
            </ol>
            <form onSubmit={submit} className="dv-setup__form">
                <h1 id="setup-title" tabIndex={-1} ref={heading}>{t.headings[step]}</h1>
                {step === 0 && <fieldset className="dv-setup__fieldset">
                    <legend>{t.language}</legend>
                    <div className="dv-setup__choices">
                        {i18n.availableLocales.map(option => <label key={option} className="dv-setup__choice">
                            <input type="radio" name="language" value={option} checked={locale === option}
                                   onChange={() => setLocale(i18n.setLocale(option))}/>
                            <span lang={option}>{languages[option]}</span>
                        </label>)}
                    </div>
                </fieldset>}

                {step === 1 && <>
                    <p className="dv-setup__description">{t.databaseDescription}</p>
                    <fieldset className="dv-setup__fieldset" disabled={testing}>
                        <legend>{t.databaseType}</legend>
                        <div className="dv-setup__choices">
                            {(Object.keys(databaseTypes) as DatabaseType[]).map(type => <label key={type} className="dv-setup__choice">
                                <input type="radio" name="database-type" value={type} checked={database.type === type}
                                       onChange={() => updateDatabase('type', type)}/>
                                <span>{databaseTypes[type]}</span>
                            </label>)}
                        </div>
                    </fieldset>
                    <fieldset className="dv-setup__fieldset dv-setup__database" disabled={testing}>
                        <label className="dv-setup__field">
                            {t.host}<input required autoComplete="off" value={database.host} onChange={e => updateDatabase('host', e.target.value)}/>
                        </label>
                        <label className="dv-setup__field">
                            {t.port}<input type="number" required min={1} max={65535} value={database.port} onChange={e => updateDatabase('port', e.target.value)}/>
                        </label>
                        <label className="dv-setup__field dv-setup__full">
                            {t.database}<input required autoComplete="off" value={database.database} onChange={e => updateDatabase('database', e.target.value)}/>
                        </label>
                        <label className="dv-setup__field dv-setup__full">
                            {t.username}<input required autoComplete="off" value={database.username} onChange={e => updateDatabase('username', e.target.value)}/>
                        </label>
                        <div className="dv-setup__field dv-setup__full">
                            <label htmlFor="setup-db-password">{t.password}</label>
                            <div className="dv-setup__password">
                                <input id="setup-db-password" type={showPassword ? 'text' : 'password'} autoComplete="off"
                                       value={database.password} onChange={e => updateDatabase('password', e.target.value)} aria-describedby="setup-password-hint"/>
                                <button type="button" className="dv-setup__link" aria-pressed={showPassword}
                                        onClick={() => setShowPassword(!showPassword)}>{showPassword ? t.hide : t.show}</button>
                            </div>
                            <small id="setup-password-hint">{t.passwordHint}</small>
                        </div>
                        {database.type === 'sqlserver' && <label className="dv-setup__choice dv-setup__full">
                            <input type="checkbox" checked={!!database.trustServerCertificate}
                                   onChange={e => updateDatabase('trustServerCertificate', e.target.checked)}/>
                            {t.trustCertificate}
                        </label>}
                    </fieldset>
                    <p className="dv-setup__feedback" role={testError ? 'alert' : 'status'}>
                        {testError ? describeSetupError(testError, locale) : testing ? t.testing
                            : tested ? <span className="dv-setup__feedback-success">{t.tested}</span> : t.testRequired}
                    </p>
                </>}

                {step === 2 && <>
                    <p className="dv-setup__description">{t.adminDescription}</p>
                    {tested === 'existing' ? <p className="dv-setup__feedback" role="status">{t.reuseAdmin}</p>
                        : <div className="dv-setup__admin">
                            <label className="dv-setup__field">{t.adminUser}<input readOnly value="admin" autoComplete="username"/></label>
                            <label className="dv-setup__field">
                                {t.adminPassword}
                                <input type="password" autoComplete="new-password" value={adminPassword} aria-invalid={adminErrors.password}
                                       aria-describedby="setup-admin-hint" onChange={e => {
                                           setAdminPassword(e.target.value);
                                           setAdminErrors({password: false, confirmation: false});
                                       }}/>
                                <small id="setup-admin-hint" role={adminErrors.password ? 'alert' : undefined}>{t.adminHint}</small>
                            </label>
                            <label className="dv-setup__field">
                                {t.confirmPassword}
                                <input type="password" autoComplete="new-password" value={confirmation} aria-invalid={adminErrors.confirmation}
                                       aria-describedby={adminErrors.confirmation ? 'setup-confirm-error' : undefined}
                                       onChange={e => {
                                           setConfirmation(e.target.value);
                                           setAdminErrors(current => ({...current, confirmation: false}));
                                       }}/>
                                {adminErrors.confirmation && <small id="setup-confirm-error" role="alert">{t.mismatch}</small>}
                            </label>
                        </div>}
                </>}

                {step === 3 && tested && <fieldset className="dv-setup__fieldset" disabled={initializing}>
                    <Summary title={t.nav[0]} edit={t.edit} onEdit={() => goTo(0)}>
                        <Detail name={t.language}>{languages[locale]}</Detail>
                    </Summary>
                    <Summary title={t.nav[1]} edit={t.edit} onEdit={() => goTo(1)}>
                        <Detail name={t.databaseType}>{databaseTypes[database.type]}</Detail>
                        {database.type === 'sqlserver' && database.trustServerCertificate &&
                            <Detail name="TLS">{t.trustCertificate}</Detail>}
                        <Detail name={t.host}>{database.host}</Detail>
                        <Detail name={t.port}>{database.port}</Detail>
                        <Detail name={t.database}>{database.database}</Detail>
                        <Detail name={t.username}>{database.username}</Detail>
                        <Detail name={t.password}>{database.password ? t.entered : t.empty}</Detail>
                    </Summary>
                    <Summary title={t.nav[2]} edit={t.edit} onEdit={() => goTo(2)}>
                        {tested === 'existing' ? <Detail name={t.adminUser}>{t.reuseAdmin}</Detail>
                            : <>
                                <Detail name={t.adminUser}>admin</Detail>
                                <Detail name={t.adminPassword}>{adminPassword ? t.entered : t.empty}</Detail>
                            </>}
                    </Summary>
                </fieldset>}
                {failure && (step === 3 || recovering || entry.error) && <p className="dv-setup__feedback" role="alert">
                    <strong>{failureTitle}</strong>{' '}{displayError(failure)}
                </p>}
                {initializing && <p className="dv-setup__feedback" role="status">{stageMessage}</p>}
                <footer className="dv-setup__actions">
                    {step > 0 && (step < 3 || tested !== undefined) && <button type="button" disabled={initializing || testing}
                                                                               onClick={() => goTo(step - 1)}>
                        <IconArrowLeft size={16}/>
                        {t.previous}
                    </button>}
                    {step === 1 ? <>
                        <button type="submit" disabled={testing}>
                            <IconLink size={16}/>
                            {t.test}
                        </button>
                        <button type="button" className="dv-setup__primary" disabled={!tested || testing} onClick={() => goTo(2)}>
                            {t.next}
                            <IconArrowRight size={16}/>
                        </button>
                    </> : (step < 3 || tested !== undefined) && <button type="submit" className="dv-setup__primary" disabled={initializing}>
                        {step < 3 ? t.next : failure ? t.retry : t.initialize}
                        {step < 3 && <IconArrowRight size={16}/>}
                    </button>}
                </footer>
            </form>
        </section>
    </main>;
}
