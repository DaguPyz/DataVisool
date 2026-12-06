/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {useState, useSyncExternalStore} from 'react';
import {Button, Input} from '@datavisool/ui';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import workbench from '@/shared/workbench/WorkbenchManagement.module.less';
import type {DevelopmentConnection} from './DevelopmentConnection.ts';
import styles from './DevelopmentSettings.module.less';

const stages = {idle: '', connecting: '正在连接开发服务', building: '正在构建插件', loading: '正在加载入口',
    connected: '已连接开发服务', disconnecting: '正在断开连接'};

export default function DevelopmentSettings({connection}: {connection: DevelopmentConnection}) {
    const tx = useDataVisoolUITranslate();
    const {address, stage, runtime, error} = useSyncExternalStore(connection.subscribe, connection.getSnapshot);
    const [input, setInput] = useState(address ?? 'http://127.0.0.1:5173');
    return <form className={styles.form} onSubmit={event => {
        event.preventDefault();
        if (address) connection.disconnect(); else connection.connect(input.trim());
    }}>
        <label htmlFor="plugin-dev-address">{tx('本机开发地址')}</label>
        <div className={styles.controls}>
            <Input id="plugin-dev-address" value={address ?? input} disabled={!!address}
                   onChange={setInput} autoComplete="off" inputMode="url" controlClassName={workbench.searchControl}/>
            <Button className={address ? workbench.secondaryButton : workbench.primaryButton}
                    type={address ? 'default' : 'primary'} htmlType="submit" disabled={stage === 'disconnecting'}>
                {tx(address ? '断开连接' : '连接')}
            </Button>
        </div>
        <small>{tx('在插件项目中运行 datavisool-cli plugin dev，复制终端输出的地址。')}</small>
        {stage !== 'idle' && <div className={styles.status} role="status">{tx(stages[stage])}
            {runtime && <div>{runtime.id} · {tx(runtime.state === 'waiting' ? '等待依赖' : runtime.state === 'active' ? '已激活'
                : runtime.state === 'failed' ? '激活失败' : runtime.state)}
                {runtime.state === 'waiting' && ' · ' + runtime.missingRequires.join(', ')}
                {runtime.state === 'failed' && !error && ' · ' + String(runtime.error)}
            </div>}
        </div>}
        {error && <div className={styles.error} role="alert">{tx(error)}</div>}
    </form>;
}
