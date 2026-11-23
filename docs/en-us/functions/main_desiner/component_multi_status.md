# Component States

Component States let one component store multiple configurations, such as default, hover, selected, or expanded states. Select a component, then open **State Management** in the configuration panel on the right to create and edit its states.

## Create and Edit States

1. Select a component and open **State Management** in the configuration area on the right.
2. Select **Add** to create a state.
3. Select a state name to switch to it. Changes to the component configuration are saved to the active state.
4. Double-click a state name to rename it. `Ctrl`-click a state to delete it; `Alt`-click a state to copy its ID.

Each state stores its own component configuration. Switching states while editing changes only the configuration currently shown in the designer.

## Switch States in a Blueprint

Add a layer node for the component to a Blueprint, then use its **Switch State** action and pass the target state ID as a parameter. To copy an ID from the state list, `Alt`-click the state and enter the copied ID in the action parameter.
