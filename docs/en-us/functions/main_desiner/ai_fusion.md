# AI-assisted Editing

Select **AI-assisted Editing** at the bottom of the Main Designer's left sidebar to open the AI task panel. Use the panel to describe a design task and run it with the current project's canvas context. Before using it, configure an available model in [AI Model Management](/functions/home/ai_model_management.md).

> **Screenshot note:** These screenshots come from the October 2026 Web guide.

![AI-assisted Editing panel in the Web app](../../assets/web-2026-10/designer-ai.webp)

## Submit a Task

1. Open the AI panel and select a model configuration and model.
2. Describe the task in the input box. Paste an image when you need a visual reference. Enter `/` to see the shortcuts supported by the panel.
3. Select **Send**. While a task is running, review its steps, progress details, and token usage. You can also stop the current task.
4. If the task asks you to confirm a canvas preview, review the temporary result and select Confirm or Reject. The result is written to the live canvas only after you confirm it.

The panel also provides task history, where you can review earlier tasks or continue an unfinished task. In Runtime Settings, you can adjust the model request timeout and context, as well as token, call-count, and duration limits for new tasks. Changes apply to tasks started afterward.

![AI Runtime Settings in the Web app](../../assets/web-2026-10/designer-ai-settings.webp)

If the model list is empty, check the model configuration and availability in [AI Model Management](/functions/home/ai_model_management.md). Review AI-generated canvas changes before confirming them.
