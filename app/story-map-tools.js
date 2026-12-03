/**
 * User Story Mapping & Core Diagram-Type WebMCP Tool Definitions
 * Registers tools via navigator.modelContext so agents can discover available diagram
 * types and build/edit User Story Maps independently of BPMN.
 */

export function registerCoreDiagramTools(controller = {}) {
  const mc = typeof navigator !== 'undefined' ? navigator.modelContext : null;
  if (!mc || typeof mc.registerTool !== 'function') return [];

  const registered = [];
  const reg = (def) => {
    mc.registerTool(def);
    registered.push(def.name);
  };

  reg({
    name: 'list_diagram_types',
    description: 'List all available diagram types supported by the application (e.g. bpmn, story-map) and which one is currently active.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    execute: async () => {
      const types = controller.getAvailableTypes
        ? controller.getAvailableTypes()
        : [
          { id: 'bpmn', label: 'BPMN Diagram', enabled: true, toolPrefix: 'bpmn / get_diagram_state / add_element' },
          { id: 'story-map', label: 'User Story Mapping', enabled: true, toolPrefix: 'usm_*' },
          { id: 'flow-diagram', label: 'Flow Diagram', enabled: false, note: 'Coming in next MVP' }
        ];
      const activeType = controller.getActiveType ? controller.getActiveType() : 'bpmn';
      return {
        content: [ { type: 'text', text: JSON.stringify({ activeType, types }, null, 2) } ],
        structuredContent: { activeType, types }
      };
    }
  });

  reg({
    name: 'get_active_diagram_type',
    description: 'Get the currently active diagram type and whether a diagram is open on canvas.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    execute: async () => {
      const activeType = controller.getActiveType ? controller.getActiveType() : null;
      const isActive = controller.isDiagramActive ? controller.isDiagramActive() : false;
      return {
        content: [ { type: 'text', text: JSON.stringify({ activeType, isActive }, null, 2) } ],
        structuredContent: { activeType, isActive }
      };
    }
  });

  reg({
    name: 'switch_diagram_type',
    description: 'Switch the active workspace to a specific diagram type ("bpmn", "story-map", or "flow-diagram") and initialize a new diagram if requested.',
    inputSchema: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: [ 'bpmn', 'story-map', 'flow-diagram' ], description: 'Target diagram type' },
        createNew: { type: 'boolean', description: 'Whether to initialize a fresh diagram (default true)' }
      },
      required: [ 'type' ]
    },
    execute: async ({ type, createNew = true }) => {
      if (!controller.switchType) {
        throw new Error('Diagram controller not mounted');
      }
      await controller.switchType(type, { createNew });
      return {
        content: [ { type: 'text', text: `Switched active diagram type to "${type}"` } ],
        structuredContent: { activeType: type, createNew }
      };
    }
  });

  reg({
    name: 'diagram_get_grid_config',
    description: 'Get the magnetic mosaic background grid configuration (gridSize in px, snapMode, activeType) enforced across all diagram types.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    execute: async () => {
      const cfg = controller.getGridConfig
        ? controller.getGridConfig()
        : { enabled: true, gridSize: 20, snapMode: 'mosaic-edges', activeType: controller.getActiveType?.() || 'bpmn' };
      return {
        content: [ { type: 'text', text: JSON.stringify(cfg, null, 2) } ],
        structuredContent: cfg
      };
    }
  });

  reg({
    name: 'diagram_snap_to_grid',
    description: 'Snap all elements in the currently active diagram (BPMN, User Story Map, or Flow Diagram) magnetically to the 20px mosaic grid edges.',
    inputSchema: { type: 'object', properties: {} },
    execute: async () => {
      if (!controller.snapToGrid) {
        throw new Error('Grid snapping controller not mounted');
      }
      const res = controller.snapToGrid();
      return {
        content: [ { type: 'text', text: `Snapped ${res.snappedCount} element(s) to the ${res.gridSize}px mosaic grid (${res.activeType}).` } ],
        structuredContent: res
      };
    }
  });

  return registered;
}

export function registerStoryMapTools(getStoryMapModeler, options = {}) {
  const mc = typeof navigator !== 'undefined' ? navigator.modelContext : null;
  if (!mc || typeof mc.registerTool !== 'function') return [];

  const getModeler = typeof getStoryMapModeler === 'function'
    ? getStoryMapModeler
    : () => getStoryMapModeler;

  const ensureActive = async () => {
    if (options.ensureStoryMapActive) {
      await options.ensureStoryMapActive();
    }
    const m = getModeler();
    if (!m) throw new Error('StoryMapModeler is not initialized');
    return m;
  };

  const registered = [];
  const reg = (def) => {
    mc.registerTool(def);
    registered.push(def.name);
  };

  reg({
    name: 'usm_get_map',
    description: 'Get the full User Story Map state (metadata, fixed levelColors, cards across Activities/Steps/Details, release slices, frames, labels, connectors).',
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
    name: 'usm_create_map',
    description: 'Create a new User Story Map with optional title, goal, scope, outcomes, and fixed horizontal levelColors.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        goal: { type: 'string' },
        scope: { type: 'string' },
        outcomes: { type: 'string' },
        levelColors: {
          type: 'object',
          properties: {
            activity: { type: 'string', enum: [ 'sky', 'amber', 'mint', 'pink', 'lavender', 'peach', 'teal' ] },
            step: { type: 'string', enum: [ 'sky', 'amber', 'mint', 'pink', 'lavender', 'peach', 'teal' ] },
            detail: { type: 'string', enum: [ 'sky', 'amber', 'mint', 'pink', 'lavender', 'peach', 'teal' ] }
          }
        }
      }
    },
    execute: async (args) => {
      const m = await ensureActive();
      await m.createDiagram(args);
      options.onDiagramReady?.();
      const state = m.getState();
      return {
        content: [ { type: 'text', text: `Created User Story Map "${state.metadata.title}"` } ],
        structuredContent: state
      };
    }
  });

  reg({
    name: 'usm_set_level_color',
    description: 'Set the fixed horizontal color for all elements in a User Story Map hierarchy level (activity, step, or detail). Each level must have a unique color; selecting a color already used by another level is blocked.',
    inputSchema: {
      type: 'object',
      properties: {
        level: { type: 'string', enum: [ 'activity', 'step', 'detail' ] },
        colorId: { type: 'string', enum: [ 'sky', 'amber', 'mint', 'pink', 'lavender', 'peach', 'teal' ] }
      },
      required: [ 'level', 'colorId' ]
    },
    execute: async ({ level, colorId }) => {
      const m = await ensureActive();
      m.setLevelColor(level, colorId);
      return {
        content: [ { type: 'text', text: `Set fixed color for "${level}" level to "${colorId}"` } ],
        structuredContent: m.getState().levelColors
      };
    }
  });

  reg({
    name: 'usm_add_activity',
    description: 'Add a Level 1 Activity card to the User Story Map backbone. Activities define vertical column lanes covering their child Steps and Stories, and can span multiple parallel step columns via usm_resize_activity.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Activity verb phrase, e.g. "Deposit a Check"' },
        x: { type: 'number' },
        y: { type: 'number' }
      },
      required: [ 'text' ]
    },
    execute: async ({ text, x, y }) => {
      const m = await ensureActive();
      const card = m.addCard({ level: 'activity', text, x, y });
      return {
        content: [ { type: 'text', text: `Added Activity "${card.text}" (${card.id})` } ],
        structuredContent: card
      };
    }
  });

  reg({
    name: 'usm_resize_activity',
    description: 'Enlarge or shrink an Activity card width in fixed step-column increments (1 step = 180px, 2 parallel steps = 380px including 20px gap, etc.). Enforces that an Activity cannot shrink smaller than its current number of child Steps, and automatically shifts neighboring Activity columns.',
    inputSchema: {
      type: 'object',
      properties: {
        activityId: { type: 'string', description: 'ID of the Level 1 Activity card to resize' },
        columnSpan: { type: 'number', description: 'Exact target number of step columns (integer >= child step count)' },
        delta: { type: 'number', description: 'Relative change in step columns (+1 to grow, -1 to shrink) when columnSpan is omitted' }
      },
      required: [ 'activityId' ]
    },
    execute: async ({ activityId, columnSpan, delta }) => {
      const m = await ensureActive();
      const res = m.resizeActivity(activityId, { columnSpan, delta });
      return {
        content: [ { type: 'text', text: `Resized Activity "${res.text}" to span ${res.columnSpan} step column(s) (width: ${res.width}px, min: ${res.minSpan})` } ],
        structuredContent: res
      };
    }
  });

  reg({
    name: 'usm_move_activity_column',
    description: 'Move or swap an Activity column (along with ALL its child Steps and child Stories) left, right, or to a 0-based targetIndex — behaving like spreadsheet column swapping (e.g., swapping Column B and Column C).',
    inputSchema: {
      type: 'object',
      properties: {
        activityId: { type: 'string', description: 'ID of the Level 1 Activity card to move/swap' },
        direction: { type: 'string', enum: [ 'left', 'right' ], description: 'Swap one column left or right' },
        targetIndex: { type: 'number', description: '0-based target column index (used when direction is omitted)' }
      },
      required: [ 'activityId' ]
    },
    execute: async ({ activityId, direction, targetIndex }) => {
      const m = await ensureActive();
      const res = m.moveActivityColumn(activityId, { direction, targetIndex });
      return {
        content: [ { type: 'text', text: res.moved ? `Moved Activity column ${activityId} from index ${res.fromIndex} to ${res.toIndex} with all child Steps and Stories.` : `Activity column ${activityId} is already at the boundary.` } ],
        structuredContent: res
      };
    }
  });

  reg({
    name: 'usm_add_step',
    description: 'Add a Level 2 Step (Epic) card underneath an Activity.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Step verb phrase, e.g. "Sign & photograph check"' },
        parentId: { type: 'string', description: 'Parent Activity card ID' },
        x: { type: 'number' },
        y: { type: 'number' }
      },
      required: [ 'text' ]
    },
    execute: async ({ text, parentId, x, y }) => {
      const m = await ensureActive();
      const card = m.addCard({ level: 'step', text, parentId, x, y });
      return {
        content: [ { type: 'text', text: `Added Step "${card.text}" (${card.id})` } ],
        structuredContent: card
      };
    }
  });

  reg({
    name: 'usm_add_detail',
    description: 'Add a Level 3 Detail (User Story) card underneath a Step.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'User story or interaction detail' },
        parentId: { type: 'string', description: 'Parent Step card ID' },
        storyPoints: { type: 'number' },
        risky: { type: 'boolean' },
        x: { type: 'number' },
        y: { type: 'number' }
      },
      required: [ 'text' ]
    },
    execute: async ({ text, parentId, storyPoints, risky, x, y }) => {
      const m = await ensureActive();
      const card = m.addCard({ level: 'detail', text, parentId, storyPoints, risky, x, y });
      return {
        content: [ { type: 'text', text: `Added Detail "${card.text}" (${card.id})` } ],
        structuredContent: card
      };
    }
  });

  reg({
    name: 'usm_update_card',
    description: 'Update text, storyPoints, risky flag, votes, or position of an existing User Story Map card.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        text: { type: 'string' },
        storyPoints: { type: 'number' },
        risky: { type: 'boolean' },
        votes: { type: 'number' }
      },
      required: [ 'id' ]
    },
    execute: async ({ id, ...patch }) => {
      const m = await ensureActive();
      const card = m.updateCard(id, patch);
      return {
        content: [ { type: 'text', text: `Updated card ${card.id}` } ],
        structuredContent: card
      };
    }
  });

  reg({
    name: 'usm_move_card',
    description: 'Move a User Story Map card to new coordinates or re-parent it.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        x: { type: 'number' },
        y: { type: 'number' },
        parentId: { type: 'string' }
      },
      required: [ 'id', 'x', 'y' ]
    },
    execute: async ({ id, x, y, parentId }) => {
      const m = await ensureActive();
      const card = m.moveCard(id, x, y, parentId);
      return {
        content: [ { type: 'text', text: `Moved card ${card.id} to (${card.x}, ${card.y})` } ],
        structuredContent: card
      };
    }
  });

  reg({
    name: 'usm_delete_element',
    description: 'Delete a card, release slice, frame, label, or connector from the User Story Map.',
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
    name: 'usm_add_release_slice',
    description: 'Add a horizontal release slice line (e.g. Release 1 — MVP) at a Y coordinate.',
    inputSchema: {
      type: 'object',
      properties: {
        label: { type: 'string' },
        y: { type: 'number' },
        color: { type: 'string' }
      },
      required: [ 'label' ]
    },
    execute: async ({ label, y, color }) => {
      const m = await ensureActive();
      const rel = m.addRelease(label, y, color);
      return {
        content: [ { type: 'text', text: `Added release slice "${rel.label}" at y=${rel.y}` } ],
        structuredContent: rel
      };
    }
  });

  reg({
    name: 'usm_add_frame',
    description: 'Add a Miro-style frame container to group cards on the User Story Map.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        x: { type: 'number' },
        y: { type: 'number' },
        width: { type: 'number' },
        height: { type: 'number' }
      },
      required: [ 'title' ]
    },
    execute: async (args) => {
      const m = await ensureActive();
      const frm = m.addFrame(args);
      return {
        content: [ { type: 'text', text: `Added frame "${frm.title}" (${frm.id})` } ],
        structuredContent: frm
      };
    }
  });

  reg({
    name: 'usm_add_connector',
    description: 'Connect two User Story Map cards with a dependency/enhancement arrow.',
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
      const conn = m.addConnector(fromId, toId, label);
      return {
        content: [ { type: 'text', text: `Connected ${fromId} -> ${toId}` } ],
        structuredContent: conn
      };
    }
  });

  reg({
    name: 'usm_auto_layout',
    description: 'Auto-arrange Activities, Steps, and Details into a clean User Story Map grid.',
    inputSchema: { type: 'object', properties: {} },
    execute: async () => {
      const m = await ensureActive();
      m.autoLayout();
      return {
        content: [ { type: 'text', text: 'Auto-laid out User Story Map' } ],
        structuredContent: m.getState()
      };
    }
  });

  reg({
    name: 'usm_export_json',
    description: 'Export the User Story Map as standardized editable JSON (user-story-map/1.0).',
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
    name: 'usm_import_json',
    description: 'Import a standardized User Story Map JSON string onto the canvas.',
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
        content: [ { type: 'text', text: 'Imported User Story Map JSON' } ]
      };
    }
  });

  return registered;
}
