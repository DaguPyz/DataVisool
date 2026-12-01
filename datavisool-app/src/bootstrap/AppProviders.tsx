/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {RootProvidersProps} from '@datavisool/sdk/plugin/contracts/ui';
import {LocalizedUiProvider} from '@/shared/ui/LocalizedUiProvider.tsx';
import type {I18nBinding} from '@datavisool/sdk/plugin/contracts/i18n';

export function AppProviders({renderContent, ...binding}: RootProvidersProps & I18nBinding) {
    return <LocalizedUiProvider binding={binding}>{renderContent()}</LocalizedUiProvider>;
}
