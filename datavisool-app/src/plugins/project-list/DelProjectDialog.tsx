/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {Button, Dialog} from "@datavisool/ui";

interface DelDialogProps {
    onOk: () => void;
    onCancel: () => void;
    visible: boolean;
    pending: boolean;
    translate: (source: string) => string;
}

const DelProjectDialog = (props: DelDialogProps) => {

    const {onOk, onCancel, visible, pending, translate: tx} = props;

    return (
        <Dialog title={tx('删除确认')} open={visible} onClose={onCancel} width={350} mask centered
                maskClosable={!pending} showClose={!pending}>
            <div style={{color: '#aeaeae', padding: 10}}>{tx('确定要删除该项目吗？')}</div>
            <div style={{display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16}}>
                <Button type="primary" onClick={onOk} loading={pending}>{tx('确认')}</Button>
                <Button type="default" onClick={onCancel} disabled={pending}>{tx('取消')}</Button>
            </div>
        </Dialog>
    )
}

export default DelProjectDialog
