# Saving and Local Snapshots

## Save a Project

Project data is saved to the server. Press `Ctrl + S` (`⌘ + S` by default on macOS), or select **Save Project** from **More Project Actions** at the top of the Main Designer. The save status at the top shows when the project is saving, when it is saved, and the most recent save time. If saving fails, select the status to retry. The editor also attempts to save before previewing or switching sub-projects.

![Save status in the Web Main Designer](../../quick_start/assets/designer-save-menu.webp)

## Automatic Local Snapshots

Every five minutes, the editor records a snapshot locally in the current browser and keeps up to the 10 most recent snapshots. Local snapshots are separate from the project saved on the server. They are for recovery and are not a replacement for manual saving; they are not automatically synchronized to other browsers or devices.

## Restore a Snapshot

Open **More Project Actions** at the top and select **Restore Local Auto-save**. Choose a snapshot from the list to restore it. If the editor detects an abnormal project, it may also open a recovery dialog and ask you to choose a snapshot from before the problem. Restoring loads that snapshot back into the editor. Review the content, then save manually to update the project on the server.
