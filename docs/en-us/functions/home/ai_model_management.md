# AI Model Management

AI Model Management stores AI service connection settings for the current account. Open **AI Model Management** from the left sidebar.

> **Screenshot note:** This screenshot comes from the October 2026 Web guide.

![Web form for creating an AI model configuration](../../assets/web-2026-10/home-ai-models.webp)

## Available Providers

The create and edit forms support OpenAI, Qwen, Kimi, Zhipu GLM, MiniMax, Doubao (Volcano Ark), Tencent Hunyuan, Google Gemini, xAI Grok, DeepSeek, Xiaomi MiMo, and Anthropic.

## Configuration Fields

- **Model Name:** Name used to identify this connection in the configuration list.
- **Provider, endpoint, and API Key:** Enter values for the selected provider. Some providers use a preset endpoint. The API Key is not shown in plain text; leave it blank while editing to keep the saved key.
- **Temperature and maximum tokens:** Whether Temperature appears and its range depend on the provider. Maximum tokens are optional; when left blank, the selected model's default is used.
- **Description, enabled status, and default model:** Record the configuration's purpose and control whether it is available. Setting a configuration as the default model also enables it automatically.

**Model Name** identifies the configuration in the list. This management form does not provide a separate input for an API model identifier.

## Manage Configurations

Create, edit, copy, or delete a configuration. You can search and paginate by name, provider, or endpoint. Copying creates an unsaved configuration; it does not copy the API Key or make the new configuration the default model.

Enabled configurations are available to the product's AI features. To use a configuration automatically as the default, set one configuration as the default model. Parameters and authentication methods vary by provider; follow the fields and prompts shown for the selected provider.
