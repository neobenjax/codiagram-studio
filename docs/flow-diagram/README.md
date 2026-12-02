# Flow Diagram Library (`lib/flow-diagram/`)

Standalone, enclosed Flowchart modeling library (`FlowDiagramJS`) with zero BPMN or Story Map dependencies.

## Elements & Connectors

* **Nodes**: Terminator (Start/End), Process, Decision, Input/Output, Subprocess, Database, Document.
* **Connectors**: Directional labeled arrows with automatic anchor routing.
* **Editing**: Drag-and-drop, 10px grid snap, inline label editing (`Double-click` / `E` / `✎`), context pad quick-append, color cycling, topological **Auto-Layout**, and undo/redo.
* **Standardized Editable Format**: `.flow.json` (`schema: "flow-diagram/1.0"`).
* **Visual Exports**: Export to `PNG`, `JPG`, `PDF`, or `SVG`.

## WebMCP Tools (`flow_*`)

`flow_get_diagram`, `flow_create_diagram`, `flow_add_node`, `flow_connect`, `flow_update_node`, `flow_delete_element`, `flow_auto_layout`, `flow_export_json`, `flow_import_json`.
