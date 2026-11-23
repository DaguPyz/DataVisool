# Loop Containers

A loop container uses one child-component layout as a template and renders it repeatedly for each item in a data array. It is useful for lists, metric cards, and repeated data items. The container repeats and arranges the items; inner components display their text, icons, values, and other content.

> **Screenshot note:** This screenshot comes from the October 2026 Web guide.

![Select a layer and configure arrangement and carousel behavior for a loop container](../../assets/web-2026-10/loop-config.webp)

## Create and Edit a Template

1. Add a **Loop Container** in the Main Designer.
2. Set its data source and confirm that the final result is an array.
3. Select the loop container, right-click the component or its layer, and choose **Loop Container** from the menu to open its inner canvas.
4. Add the components to repeat on the inner canvas and configure their position and style.
5. Set static example data for the inner components. From the upper-right corner, select **More Project Actions → Return to Main Project**, then save the entire project.
6. Preview the project and check that each data item is repeated according to the template.

![Return to Main Project entry point in the loop template](../../assets/web-2026-10/loop-return.webp)

## Data Rules

Configure a loop container with any data source provided by the designer. At runtime, the result must be an array; each item creates one template instance. If the result is not an array, the loop container will not render as expected.

While editing the inner template, data settings for inner components provide static data only. The designer uses the first item from the loop data as an editing example to help configure field mappings. In Preview, each item is passed to its corresponding inner component.

## Arrangement and Carousel

Use **Style** settings on the loop container to configure:

- Layout direction: horizontal or vertical.
- Horizontal and vertical spacing.
- Whether items wrap to another row.
- Overflow: hide or scroll.
- Infinite carousel: choose a direction, speed, and pause duration in seconds.

The carousel runs in Preview and Publish, and requires at least two data items. It does not run while editing the template.

## Blueprint Interactions

A loop container can emit **On Component Load Complete** and **On Click** events and accept show, hide, and update-component-data actions. Pass a new array to **Update Component Data** to replace the current list data.
