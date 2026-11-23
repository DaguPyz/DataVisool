# Frequently Asked Questions

## Why can't I see User Management or Settings?

The **User Management** and **Settings** entries on the home page are shown only to system administrators. Standard accounts can open Account Settings from the account menu in the lower-left corner. Do not try to bypass an access request by changing the URL; the server checks permissions as well.

## Why can't I find a local snapshot in another browser?

**Save Project** writes the current content to the server. Automatic snapshots are stored locally in the current browser every five minutes, with up to 10 snapshots retained. A snapshot from the original browser may not be available after switching devices or browsers, or after clearing site data. Open **More Project Actions → Restore Local Auto-save** to recover one. See [Saving](/functions/main_desiner/save.md).

## Why doesn't Preview open a page?

Preview saves the project first, then opens a new browser tab. Check whether saving failed and whether the browser blocked the new tab. To share with visitors, use the release URL from **Release Management** and check the release's password and expiration settings.

## Why can't visitors access a release page?

Check that the release record exists, has not expired, and uses the expected access password. The browser must also be able to reach the current site and any external data or media resources the project depends on. Edit the release record to adjust its expiration or password. See [Release Management](/functions/home/release_management.md).

## Why are images, videos, or fonts missing after import?

Check that the ZIP package can be read and that the resource files and external links referenced by the project are still available. Export can encrypt a project package; enter the correct password when importing an encrypted package. If the package contains encrypted data sources, enter the import password for those as well. A local browser snapshot is available only in that browser and does not replace an exported project package. See [Import and Export Projects](/functions/main_desiner/export_import.md).

## Why can't AI send a task, or find the model I want?

Add and enable a model configuration under **AI Model Management** on the home page. In the designer's **AI-assisted Editing** panel, select both a model configuration and a model. The management page stores provider connection settings; available models are the ones loaded by the AI panel. Multiple providers are supported; DeepSeek is not the only option. Tasks cannot run normally if no model is available, the endpoint is incorrect, or the server cannot reach the provider. See [AI Model Management](/functions/home/ai_model_management.md).

## Why can't SQL run a non-SELECT statement after I enabled “Allow SQL Scripts”?

The database connection form has this switch, but the Web SQL execution interface still requires statements to begin with `SELECT`. Do not treat the switch as a guarantee that writes, stored procedures, or arbitrary SQL are supported. See [Database Management](/functions/home/database.md).

## How do I check for Web updates?

System administrators can check for Web updates under **Settings → About**. An update notice provides version information; a site maintainer still needs to update the server. This is not an automatic desktop-app download and installation flow. See the [Upgrade Guide](/upgrade/upgrade.md).

## Why can't I drag a Blueprint node onto the canvas?

First confirm that Blueprint has loaded. A component node or a node for a global variable with the same name cannot be added more than once in the same Blueprint; check whether it is already on the canvas. Switch to **Function Nodes** to find built-in logic. See the [Blueprint Workflow](/functions/blue_print/use_flow.md).

## How do I contact a person for support?

Use **Help** on the home page to find contact and feedback options. You can also contact `1182810784@qq.com`, WeChat `P2016137144`, or QQ `1182810784`. Include the version, steps to reproduce, and error details in your feedback. Do not include account passwords or API Keys.
