# Quick Start

Use one chart to walk through creating, configuring, previewing, and publishing a project. Before you begin, ask your administrator for the site address and an account. The screenshots below use a sample project and show the Chinese interface labels alongside their English meanings.

## 1. Sign In

Open the site address in a browser, enter your username and password, then select **登录 (Sign In)**. After signing in, you will arrive at the Console.

![DataVisool Web sign-in page](../assets/login-current.webp)

## 2. Create a Project

In the upper-right corner of the Console, select **新建项目 (New Project)**. You can also open **项目列表 (Project List)** on the left first, then create a project there.

![Console and the New Project entry point](../assets/console-dashboard.webp)

Enter a project name. A description is optional and can contain up to 200 characters. The default canvas size is 1920 px wide by 1080 px high; both values can be changed, down to a minimum of 300 px. Select **创建项目 (Create Project)** to open the designer.

![New Project dialog](assets/project-create.webp)

## 3. Add a Component and Configure Its Data

Open **组件库 (Component Library)** on the left side of the designer. Browse by category or search for a component, then drag it to the desired position on the canvas and release it. Select the component and use **基础 (Basic)** in the right panel to adjust its size and position.

![Component Library and canvas](assets/designer-components.webp)

Select the component, open **数据 (Data)** on the right, and choose **静态数据 (Static Data)** under **数据源 (Data Source)**. Edit the JSON and select **测试 (Test)**. Review **响应结果 (Response)**, then select **保存 (Save)** to apply the configuration.

![Component data settings with a static-data example](assets/designer-data.webp)

Scroll the data configuration panel to see the filter and the **测试 (Test)** and **保存 (Save)** actions.

![Testing and saving static data](assets/designer-data-test-save.webp)

For business data, choose the source that fits your use case: API, shared API, database, WebSocket, or MQTT. Configure shared APIs and databases first under **数据源管理 (Data Source Management)** in the Console.

[Read about Data Source Management](/functions/home/datasource_management.md)

## 4. Configure Component Interactions (Optional)

Open **更多项目操作 (More Project Actions)** in the designer's upper-right corner and select **打开蓝图 (Open Blueprint)**. Drag two layer nodes onto the Blueprint canvas, then connect the first node's event output to the second node's action input.

![Blueprint example](assets/designer-blueprint.webp)

[Read the Blueprint workflow](/functions/blue_print/use_flow.md)

For AI-assisted editing, sign in with your own account and add and enable a configuration in [AI Model Management](/functions/home/ai_model_management.md).

[Read about AI-assisted editing](/functions/main_desiner/ai_fusion.md)

## 5. Save, Preview, and Publish

Open **更多项目操作 (More Project Actions)** in the designer's upper-right corner and select **保存项目 (Save Project)**.

![Save Project entry point](assets/designer-save-menu.webp)

Select **预览 (Preview)** to check the page. When it is ready, select **发布 (Publish)** and configure the publishing method, access permissions, and expiration period as needed.

![Publish settings](assets/designer-publish.webp)

Find release records under **发布管理 (Release Management)** in the Console.

[Read about publishing](/functions/main_desiner/publish/publish.md)

For instructions on deploying the Web service, see the [Web Deployment Guide](/deploy/web.md).
