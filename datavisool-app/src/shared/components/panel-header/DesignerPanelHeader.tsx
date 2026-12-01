/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {useState, type ReactNode} from 'react';
import {IconX, IconEllipsis} from '@datavisool/icons';
import {Dropdown, type DropdownMenuItem} from '@datavisool/ui';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import './DesignerPanelHeader.less';

interface DesignerPanelHeaderProps {
    title: string;
    onClose(): void;
    actions?: ReactNode;
    menuItems?: DropdownMenuItem[];
}

export default function DesignerPanelHeader({title, actions, menuItems, onClose}: DesignerPanelHeaderProps) {
    const [menuOpen, setMenuOpen] = useState(false);
    const tx = useDataVisoolUITranslate();
    const closeLabel = `${tx('关闭')} ${tx(title)}`;

    return (
        <div className="designer-panel-header" data-escape-boundary={menuOpen ? '' : undefined}>
            <h2 className="designer-panel-header-title" title={tx(title)}>{tx(title)}</h2>
            <div className="designer-panel-header-actions">
                {actions}
                {!!menuItems?.length && (
                    <Dropdown items={menuItems} trigger={['click']} placement="bottomRight"
                              open={menuOpen} onOpenChange={setMenuOpen}>
                        <button type="button" className="designer-panel-header-button"
                                title={tx('更多操作')} aria-label={tx('更多操作')}>
                            <IconEllipsis size={16} aria-hidden="true"/>
                        </button>
                    </Dropdown>
                )}
                <button type="button" className="designer-panel-header-button"
                        title={closeLabel} aria-label={closeLabel} onClick={() => onClose()}>
                    <IconX size={16} strokeWidth={0.75} aria-hidden="true"/>
                </button>
            </div>
        </div>
    );
}
