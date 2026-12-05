/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {getContext} from '@/visloom/index.ts';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {LocalizedText} from '@datavisool/ui/basic';
import {useState} from "react";
import {Control, FieldChangeData, DatavisoolGUI} from "@datavisool/ui";
import { IStaticData } from "@datavisool/sdk/types";
import DataUtil from "@/util/DataUtil.ts";
import {SafeEvalUtil} from "@/util/SafeEvalUtil.ts";
import { resolveInitialStaticData } from "./StaticDataConfigUtil.ts";
import {useConfigDraft} from '@/shared/designer/useConfigDraft';

export interface StaticDataConfigProps {
  draftValue?: any;
  defaultValue?: any;
  data: IStaticData;
  onSave: (data: any, testResult?: any) => void;
  saveUnchanged?: boolean;
}

export function StaticDataConfig(props: StaticDataConfigProps) {
    const globalMessage = getContext().get(globalMessageKey);
  const { data, draftValue, defaultValue, onSave, saveUnchanged = false } = props;
  const draft = useConfigDraft({data, draftValue, defaultValue}, saved => {
    const config = resolveInitialStaticData(saved.data, saved);
    return {config, text: JSON.stringify(config.value, null, 2) ?? "", result: "", changed: false};
  }).current;
  const [, setCount] = useState(0);

  const resolvePreviewData = () => {
    return DataUtil.getStaticDataAsync(draft.config);
  };

  const flashStaticData = async () => {
    if (draft.changed || saveUnchanged) {
      const finalData = await resolvePreviewData();
      if (finalData == null)
        globalMessage.error(<LocalizedText source={"格式错误，请检查"}/>);
      else onSave(draft.config, finalData);
    } else {
      globalMessage.info(<LocalizedText source={"数据无变化"}/>);
    }
  };

  const schema: Control = {
    type: "grid",
    config: { gridGap: "10px" },
    children: [
      {
        type: "code-editor",
        config: {
          height: 250,
          fullScreen: true,
        },
        value: draft.text,
      },
      {
        type: "card-panel",
        label: "过滤器",
        config: {
          contentStyle: { padding: 0 },
        },
        children: [
          {
            id: "filter",
            key: "filter",
            type: "code-editor",
            config: {
              height: 150,
              language: "javascript",
              fullScreen: true,
            },
            value:
              draft.config.filter ??
              "function filter(data){\n\treturn data\n}",
          },
        ],
      },
      {
        type: "card-panel",
        label: "响应结果",
        config: {
          contentStyle: { padding: 0 },
        },
        children: [
          {
            id: "testRes",
            type: "code-editor",
            config: {
              readonly: true,
              height: 130,
            },
            reRender: true,
            value: draft.result,
          },
        ],
      },
      {
        type: "grid",
        config: { columns: 2 },
        children: [
          {
            id: "doTest",
            type: "button",
            config: {
              children: "测试",
              type: "default",
              background: "#474747",
            },
          },
          {
            id: "doStaticSave",
            type: "button",
            config: {
              children: "保存",
            },
          },
        ],
      },
    ],
  };

  const onFieldChange = (fieldChangeData: FieldChangeData) => {
    const { id, data } = fieldChangeData;
    switch (id) {
      case "doTest":
        doTest();
        break;
      case "doStaticSave":
        flashStaticData();
        break;
      case "filter":
        draft.config.filter = data as string;
        draft.changed = true;
        setCount(value => value + 1);
        break;
      case "testRes":
        break;
      default:
        draft.text = data as string;
        draft.config.value = SafeEvalUtil.run(draft.text);
        draft.changed = true;
        setCount(value => value + 1);
    }
  };

  const doTest = async () => {
    const result = await resolvePreviewData();
    if (result != null) {
      draft.result = JSON.stringify(result, null, 2);
      setCount((value) => value + 1);
    } else {
      globalMessage.error(<LocalizedText source={"格式错误，请检查"}/>);
    }
  };

  return <DatavisoolGUI syncFieldValues schema={schema} onFieldChange={onFieldChange} />;
}
