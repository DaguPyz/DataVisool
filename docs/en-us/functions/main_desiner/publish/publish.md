# Publish

Publishing creates an accessible presentation page for the current main project. Use it to share or deliver a project; use Preview to check a project while signed in. Open the publishing dialog with the **Publish** button at the top of the Main Designer. Publishing always applies to the main project, even if you are editing one of its sub-projects.

![Publish settings in the Web app](../../../quick_start/assets/designer-publish.webp)

## Publish a Project

1. Open the publishing dialog and choose a release type.
2. To restrict access, enable **Access Encryption** and set a password.
3. Set an expiration period in days, if needed. Leave it blank for a release that does not expire.
4. Select **Publish Project**. After publishing, the dialog provides a **View Release** entry.

### Release Types

- **Overwrite Release:** Update the most recently updated release record for this main project and keep its access link. If there is no existing release, create the first one. Choose Incremental Release to keep an older version.
- **Incremental Release:** Create a new release link. Use it to keep the current version and share another release alongside it.

When Access Encryption is enabled, visitors must enter the password to view the release page. Share the password with them through a secure channel.

## View and Manage Releases

Select **View Release** to open the release page in a new browser tab. You can also review release records and access links under [Release Management](/functions/home/release_management.md) on the home page. The release page uses the project's canvas dimensions and screen-fit mode. Check components, data sources, and external assets before publishing.
