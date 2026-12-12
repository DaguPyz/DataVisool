-- Licensed under the DataVisool License. See the LICENSE file distributed with this software.
CREATE INDEX idx_project_release_group_main ON project_release (group_id, group_main, deleted);
