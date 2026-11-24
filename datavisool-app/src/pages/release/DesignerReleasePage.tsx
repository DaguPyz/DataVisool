/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import type {DesignerSessionFactory} from '@datavisool/sdk/plugin/contracts/designerRuntime';
import type {GlobalModalService} from '@datavisool/sdk/plugin/contracts/globalModal';
import {useParams} from "react-router-dom";
import DesignerRelease from "../../designer/release/DesignerRelease.tsx";
import {Base64Util} from "@datavisool/sdk";

export default function DesignerReleasePage({createSession, globalModal}: {
    createSession: DesignerSessionFactory;
    globalModal: GlobalModalService;
}) {
    const params = useParams();
    const id = Base64Util.fromBase64(params.id as string);
    return <DesignerRelease key={id} id={id} createSession={createSession} globalModal={globalModal}/>
}
