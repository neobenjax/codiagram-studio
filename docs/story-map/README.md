# User Story Mapping Library (`lib/story-map/`)

Standalone, enclosed User Story Mapping modeling library (`StoryMapJS`) with zero BPMN dependencies.

## Features

* **3-Level Hierarchy**:
  1. **L1 Activities** (top horizontal backbone)
  2. **L2 Steps / Epics** (subtasks underneath Activities)
  3. **L3 Details / User Stories** (prioritized vertical cards underneath Steps)
* **Fixed Horizontal Level Colors**: Selecting a color for any level updates and locks all horizontal elements in that level consistently.
* **Miro-Inspired Board Elements**:
  * Sticky-note cards with inline editing (`Double-click` / `E` / `✎`), story points, `⚠ Risky` assumption flag, and dot-voting (`👍`).
  * Draggable horizontal **Release Slices** (e.g. `Release 1 — MVP`).
  * Resizable **Frames**, **Text Labels**, **Connectors**, and **Auto-Layout**.
* **Standardized Editable Format**: `.storymap.json` (`schema: "user-story-map/1.0"`).
* **Visual Exports**: Export to `PNG`, `JPG`, `PDF`, or `SVG`.

## WebMCP Tools (`usm_*`)

`usm_get_map`, `usm_create_map`, `usm_set_level_color`, `usm_add_activity`, `usm_add_step`, `usm_add_detail`, `usm_update_card`, `usm_move_card`, `usm_delete_element`, `usm_add_release_slice`, `usm_add_frame`, `usm_add_connector`, `usm_auto_layout`, `usm_export_json`, `usm_import_json`.
