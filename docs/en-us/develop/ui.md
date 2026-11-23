# Configuration Panels and JSON Schema UI

Custom components can use `DatavisoolGUI` from `@datavisool/ui/schema` to generate a configuration panel from a `Control` schema. The current Web host exposes the schema UI on `window.DataVisoolUI`, and `datavisool-cli` maps `@datavisool/ui/schema` to that global object. This approach can be used by server components uploaded to the current Web host.

The CLI template declares only `@datavisool/sdk` by default. To use `DatavisoolGUI`, add an `@datavisool/ui` development dependency that matches the host version. This supports local preview and TypeScript type checking; the CLI treats the UI package as a host external dependency when building. When building from the DataVisool-Desktop source, first run `pnpm -F @datavisool/ui build` from the repository root. Then, from the component project, run `pnpm add -D /path/to/DataVisool-Desktop/datavisool-ui`, replacing the path with the local repository path.

## Minimal Example

This example uses the template button's `style` configuration. The `key` path determines the shape of `dataFragment`. The root `key: 'style'` means that changing the font size creates `{style: {fontSize: 20}}`, which can be passed directly to the controller to merge.

```tsx
import React from "react";
import {DatavisoolGUI, type Control, type FieldChangeData} from "@datavisool/ui/schema";
import {Controller} from "./controller";

export const BaseButtonStyleConfig: React.FC<{controller: Controller}> = ({controller}) => {
  const style = controller.getConfig()?.style;
  const schema: Control = {
    type: "grid",
    key: "style",
    children: [
      {
        type: "accordion",
        label: "基础设置",
        children: [
          {
            type: "grid",
            children: [
              {type: "input", label: "内容", key: "content", value: style?.content},
              {
                type: "number-input",
                label: "字号",
                key: "fontSize",
                value: style?.fontSize,
                config: {min: 1, max: 100, step: 1},
              },
              {type: "color-picker", label: "文字颜色", key: "color", value: style?.color},
            ],
          },
        ],
      },
    ],
  };

  const onFieldChange = ({dataFragment}: FieldChangeData) => {
    controller.update(dataFragment as any);
  };

  return <DatavisoolGUI schema={schema} onFieldChange={onFieldChange}/>;
};
```

`FieldChangeData` contains the control value `data`, identifier `id`, field path, and configuration fragment `dataFragment`. For a simple field, pass `dataFragment` directly to `controller.update()`. If a field requires dependent changes or conversion, handle it using `id` and `data` in `onFieldChange` before updating.

## Common Controls

The current schema control table supports fields such as `input`, `number-input`, `color-picker`, `select`, `switch`, `slider`, `checkbox`, `radio`, and `text-area`. Use `grid`, `accordion`, and `sub-accordion` for layout and grouping. The current `@datavisool/ui/schema` `UIMap` registry determines available control types. Put properties in `config`, for example:

```ts
{
  type: "select",
  label: "对齐方式",
  key: "align",
  value: style.align,
  config: {
    options: [
      {label: "左对齐", value: "left"},
      {label: "居中", value: "center"},
      {label: "右对齐", value: "right"},
    ],
  },
}
```

Control properties and available options depend on the installed UI version's `Control` type and the corresponding control props. When adding a new component setting, also provide its default value in `getInitConfig()`.
