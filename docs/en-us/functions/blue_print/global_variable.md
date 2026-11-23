# Global Variables

> **Screenshot note:** This screenshot comes from the October 2026 Web guide.

![Global Variable entry point, assignment, and reuse limitations in Blueprint](../../assets/web-2026-10/blueprint-variables.webp)

Global Variable nodes in a Blueprint come from [Global Variables](/functions/main_desiner/global_variable.md) in the Main Designer.

## How to Use Them

1. Create a global variable in the Main Designer.
2. Return to Blueprint and switch to **Global Variables**.
3. Drag the corresponding variable onto the canvas.
4. Pass a new value through the **Update Data** input anchor.
5. Continue the flow from the **On Data Change** output anchor.

## What You Can Do

- Update a global variable's value from a Blueprint.
- Trigger subsequent interactions when a global variable changes.

## Notes

- A variable node does not appear in Blueprint until the global variable has been created.
- A global variable node can generally be added only once; duplicate use is restricted.
