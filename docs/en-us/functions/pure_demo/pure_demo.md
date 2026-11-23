# Web Publish Preview

In the Web app, **Release Management** shows published projects. Visitors who open a release link see a read-only presentation page containing the canvas content saved at publish time. It does not provide the designer's editing panels.

## Open a Published Project

1. Complete and save the project in the Main Designer.
2. Open **Release Management** on the home page and create or find the corresponding release.
3. Use the preview entry in Release Management to open the project.
4. If the release requires an access password, visitors must enter it before the content loads.

Release page URLs use the form `/release/<encoded release ID>`. Published content loads the resources, fonts, dynamic scripts, and server components configured for the project. The browser must still be able to access those resources.

## Difference from Designer Preview

- `/release/:id` displays a published project and can require a release password.
- `/preview` is the signed-in project preview and requires user authentication.
- The current Web routes do not have a separate demo-project list, local ZIP import, or demo-project deletion workflow. This page describes Web publish preview.

If a release page is missing an image, font, or component, check the resources included with the release and whether the browser can access their URLs.
