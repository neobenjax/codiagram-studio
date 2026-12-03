/**
 * Flow Diagram WebMCP Tool Definitions (prefixed flow_*)
 */

export function registerFlowDiagramTools(getFlowModeler, options = {}) {
  const mc = typeof navigator !== 'undefined' ? navigator.modelContext : null;
  if (!mc || typeof mc.registerTool !== 'function') return [];

  const getModeler = typeof getFlowModeler === 'function'
    ? getFlowModeler
    : () => getFlowModeler;

  const ensureActive = async () => {
    if (options.ensureFlowActive) {
      await options.ensureFlowActive();
    }
    const m = getModeler();
    if (!m) throw new Error('FlowDiagramModeler is not initialized');
    return m;
  };

  const registered = [];
  const reg = (def) => {
    mc.registerTool(def);
    registered.push(def.name);
  };

  reg({
    name: 'flow_get_diagram',
    description: 'Get the current Flow Diagram state (nodes and edges).',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    execute: async () => {
      const m = await ensureActive();
      const state = m.getState();
      return {
        content: [ { type: 'text', text: JSON.stringify(state, null, 2) } ],
        structuredContent: state
      };
    }
  });

  reg({
    name: 'flow_create_diagram',
    description: 'Create a new Flow Diagram.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' }
      }
    },
    execute: async (args) => {
      const m = await ensureActive();
      await m.createDiagram(args);
      options.onDiagramReady?.();
      const state = m.getState();
      return {
        content: [ { type: 'text', text: `Created Flow Diagram "${state.metadata.title}"` } ],
        structuredContent: state
      };
    }
  });

  reg({
    name: 'flow_add_node',
    description: 'Add a node to the Flow Diagram (terminator, process, decision, io, subprocess, database, document).',
    inputSchema: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: [ 'terminator', 'process', 'decision', 'io', 'subprocess', 'database', 'document' ] },
        label: { type: 'string' },
        x: { type: 'number' },
        y: { type: 'number' },
        color: { type: 'string', enum: [ 'white', 'blue', 'emerald', 'amber', 'purple', 'rose', 'peach', 'teal', 'slate' ] }
      },
      required: [ 'type', 'label' ]
    },
    execute: async (args) => {
      const m = await ensureActive();
      const node = m.addNode(args);
      return {
        content: [ { type: 'text', text: `Added ${node.type} "${node.label}" (${node.id})` } ],
        structuredContent: node
      };
    }
  });

  reg({
    name: 'flow_connect',
    description: 'Connect two Flow Diagram nodes with a directional arrow.',
    inputSchema: {
      type: 'object',
      properties: {
        fromId: { type: 'string' },
        toId: { type: 'string' },
        label: { type: 'string' }
      },
      required: [ 'fromId', 'toId' ]
    },
    execute: async ({ fromId, toId, label }) => {
      const m = await ensureActive();
      const edge = m.addEdge(fromId, toId, label);
      return {
        content: [ { type: 'text', text: `Connected ${fromId} -> ${toId}` } ],
        structuredContent: edge
      };
    }
  });

  reg({
    name: 'flow_update_node',
    description: 'Update a Flow Diagram node label, type, color, or coordinates.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        label: { type: 'string' },
        type: { type: 'string', enum: [ 'terminator', 'process', 'decision', 'io', 'subprocess', 'database', 'document' ] },
        color: { type: 'string', enum: [ 'white', 'blue', 'emerald', 'amber', 'purple', 'rose', 'peach', 'teal', 'slate' ] },
        x: { type: 'number' },
        y: { type: 'number' }
      },
      required: [ 'id' ]
    },
    execute: async ({ id, ...patch }) => {
      const m = await ensureActive();
      const node = m.updateNode(id, patch);
      return {
        content: [ { type: 'text', text: `Updated node ${node.id}` } ],
        structuredContent: node
      };
    }
  });

  reg({
    name: 'flow_delete_element',
    description: 'Delete a node or edge from the Flow Diagram.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' }
      },
      required: [ 'id' ]
    },
    execute: async ({ id }) => {
      const m = await ensureActive();
      m.deleteElement(id);
      return {
        content: [ { type: 'text', text: `Deleted element ${id}` } ],
        structuredContent: { deletedId: id }
      };
    }
  });

  reg({
    name: 'flow_auto_layout',
    description: 'Align all Flow Diagram nodes cleanly to the 20px mosaic grid (snapping coordinates/dimensions, aligning nearly-collinear rows/columns, and resolving overlaps) while strictly preserving the user-defined placement and orientation.',
    inputSchema: { type: 'object', properties: {} },
    execute: async () => {
      const m = await ensureActive();
      m.autoLayout();
      return {
        content: [ { type: 'text', text: 'Aligned Flow Diagram to the 20px mosaic grid while preserving placement and orientation' } ],
        structuredContent: m.getState()
      };
    }
  });

  reg({
    name: 'flow_export_json',
    description: 'Export the Flow Diagram as standardized editable JSON (flow-diagram/1.0).',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    execute: async () => {
      const m = await ensureActive();
      const { json } = await m.saveJSON({ format: true });
      return {
        content: [ { type: 'text', text: json } ]
      };
    }
  });

  reg({
    name: 'flow_import_json',
    description: 'Import a standardized Flow Diagram JSON string onto the canvas.',
    inputSchema: {
      type: 'object',
      properties: {
        json: { type: 'string' }
      },
      required: [ 'json' ]
    },
    execute: async ({ json }) => {
      const m = await ensureActive();
      await m.importJSON(json);
      options.onDiagramReady?.();
      return {
        content: [ { type: 'text', text: 'Imported Flow Diagram JSON' } ]
      };
    }
  });

  return registered;
}
