/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import ReactDOM from "react-dom";
import {lazy, Suspense} from "react";
import {Loading} from "@datavisool/ui";
import type {GlobalModalService} from '@datavisool/sdk/plugin/contracts/globalModal';

const BluePrint = lazy(() => import("@/plugins/editor-blueprint/BluePrint.tsx"));

function BluePrintDialog({onClose, globalModal}: {onClose(): void; globalModal: GlobalModalService}) {
    return ReactDOM.createPortal(
        <div style={{
            position: 'fixed',
            inset: '0',
            zIndex: 9998,
            backgroundColor: '#151515',
            overflow: 'hidden'
        }}>
            <Suspense fallback={<Loading/>}>
                <BluePrint onClose={onClose} globalModal={globalModal}/>
            </Suspense>
        </div>, document.body);
}

export default BluePrintDialog;
