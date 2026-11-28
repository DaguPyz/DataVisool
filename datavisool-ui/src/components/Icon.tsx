/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {ComponentType} from 'react';
import * as icons from '@datavisool/icons';
import type {IconProps} from '@datavisool/icons';

export type {IconProps} from '@datavisool/icons';

// The original UI exports default to 16 px, independently of surrounding text.
function withUISize(Icon: ComponentType<IconProps>) {
    return function UIIcon({size = 16, ...props}: IconProps) {
        return <Icon size={size} {...props}/>;
    };
}

export const IconX = /* @__PURE__ */ withUISize(icons.IconX);
export const IconPlus = /* @__PURE__ */ withUISize(icons.IconPlus);
export const IconMinus = /* @__PURE__ */ withUISize(icons.IconMinus);
export const IconChevronRight = /* @__PURE__ */ withUISize(icons.IconChevronRight);
export const IconChevronLeft = /* @__PURE__ */ withUISize(icons.IconChevronLeft);
export const IconChevronDown = /* @__PURE__ */ withUISize(icons.IconChevronDown);
export const IconInfo = /* @__PURE__ */ withUISize(icons.IconInfo);
export const IconMaximize = /* @__PURE__ */ withUISize(icons.IconMaximize);
export const IconLoader = /* @__PURE__ */ withUISize(icons.IconLoader);
export const IconAlertCircle = /* @__PURE__ */ withUISize(icons.IconAlertCircle);
export const IconCheckCircle = /* @__PURE__ */ withUISize(icons.IconCheckCircle);
export const IconXCircle = /* @__PURE__ */ withUISize(icons.IconXCircle);
export const IconImagePlus = /* @__PURE__ */ withUISize(icons.IconImagePlus);
export const IconTrash = /* @__PURE__ */ withUISize(icons.IconTrash);
