import CommandStack from './CommandStack.js';
import {
  FLOW_NODE_COLORS,
  createEmptyFlowDiagram
} from './SampleFlowDiagram.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const GRID_SIZE = 20;

function snapToGrid(value) {
  return Math.round(Number(value || 0) / GRID_SIZE) * GRID_SIZE;
}

function uid(prefix) {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function getColorSpec(colorId) {
  return FLOW_NODE_COLORS.find((c) => c.id === colorId) || FLOW_NODE_COLORS[0];
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getAnchorPoints(from, to) {
  const fx = from.x + from.width / 2;
  const fy = from.y + from.height / 2;
  const tx = to.x + to.width / 2;
  const ty = to.y + to.height / 2;
  const dx = tx - fx;
  const dy = ty - fy;

  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0
      ? { x1: from.x + from.width, y1: fy, x2: to.x, y2: ty }
      : { x1: from.x, y1: fy, x2: to.x + to.width, y2: ty };
  }
  return dy >= 0
    ? { x1: fx, y1: from.y + from.height, x2: tx, y2: to.y }
    : { x1: fx, y1: from.y, x2: tx, y2: to.y + to.height };
}

export default class FlowDiagramModeler {
  constructor(options = {}) {
    this._container = typeof options.container === 'string'
      ? document.querySelector(options.container)
      : options.container;

    if (!this._container) {
      throw new Error('FlowDiagramModeler requires a valid container element');
    }

    this._listeners = new Map();
    this._state = createEmptyFlowDiagram();
    this._selectedId = null;
    this._activeTool = 'select';
    this._connectSourceId = null;
    this._viewport = { x: 0, y: 0, scale: 1 };
    this._drag = null;

    this._commandStack = new CommandStack((ev) => {
      this._emit('commandStack.changed', ev);
    });

    this._initDOM();
    this._bindEvents();
    this.render();
  }

  on(event, fn) {
    if (!this._listeners.has(event)) {
      this._listeners.set(event, new Set());
    }
    this._listeners.get(event).add(fn);
    return () => this.off(event, fn);
  }

  off(event, fn) {
    this._listeners.get(event)?.delete(fn);
  }

  _emit(event, payload) {
    for (const fn of this._listeners.get(event) || []) {
      try {
        fn(payload);
      } catch (err) {
        console.error(`[FlowDiagramModeler] listener error on ${event}:`, err);
      }
    }
  }

  get(service) {
    if (service === 'commandStack') {
      return {
        undo: () => this.undo(),
        redo: () => this.redo(),
        canUndo: () => this._commandStack.canUndo(),
        canRedo: () => this._commandStack.canRedo(),
        clear: () => this._commandStack.clear()
      };
    }
    if (service === 'canvas') {
      return {
        zoom: (arg) => this.zoom(arg),
        viewbox: () => ({ ...this._viewport })
      };
    }
    throw new Error(`Unknown FlowDiagram service: ${service}`);
  }

  _initDOM() {
    this._container.innerHTML = '';
    this._root = document.createElement('div');
    this._root.className = 'fd-root';
    this._root.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden;background-color:#ffffff;user-select:none;';

    this._palette = document.createElement('div');
    this._palette.className = 'fd-palette';
    this._palette.innerHTML = `
      <button type="button" class="fd-pal-btn active" data-tool="select" title="Select / Pan">↖<span>Select</span></button>
      <div class="fd-pal-sep"></div>
      <button type="button" class="fd-pal-btn" data-add-type="terminator" title="Start / End Terminator">⬭<span>Start/End</span></button>
      <button type="button" class="fd-pal-btn" data-add-type="process" title="Process Step">▭<span>Process</span></button>
      <button type="button" class="fd-pal-btn" data-add-type="decision" title="Decision Branch">◇<span>Decision</span></button>
      <button type="button" class="fd-pal-btn" data-add-type="io" title="Input / Output">▱<span>I/O</span></button>
      <button type="button" class="fd-pal-btn" data-add-type="subprocess" title="Subprocess">⊞<span>Subproc</span></button>
      <button type="button" class="fd-pal-btn" data-add-type="database" title="Database">⛁<span>Database</span></button>
      <button type="button" class="fd-pal-btn" data-add-type="document" title="Document">📄<span>Doc</span></button>
      <div class="fd-pal-sep"></div>
      <button type="button" class="fd-pal-btn" data-tool="connect" title="Connect Nodes">↗<span>Connect</span></button>
      <button type="button" class="fd-pal-btn" data-action="auto-layout" title="Auto-layout Flowchart">⇶<span>Layout</span></button>
    `;
    this._root.appendChild(this._palette);

    this._svg = document.createElementNS(SVG_NS, 'svg');
    this._svg.setAttribute('class', 'fd-svg');
    this._svg.style.cssText = 'width:100%;height:100%;display:block;cursor:grab;';
    this._root.appendChild(this._svg);

    this._contextPad = document.createElement('div');
    this._contextPad.className = 'fd-context-pad hidden';
    this._root.appendChild(this._contextPad);

    this._editorEl = document.createElement('textarea');
    this._editorEl.className = 'fd-inline-editor hidden';
    this._root.appendChild(this._editorEl);

    this._container.appendChild(this._root);
  }

  _bindEvents() {
    this._palette.addEventListener('click', (e) => {
      const btn = e.target.closest('.fd-pal-btn');
      if (!btn) return;
      if (btn.dataset.tool) {
        this._setActiveTool(btn.dataset.tool);
      } else if (btn.dataset.addType) {
        const t = btn.dataset.addType;
        const defaults = {
          terminator: 'Start / End',
          process: 'Process Step',
          decision: 'Condition?',
          io: 'Input / Output',
          subprocess: 'Subprocess',
          database: 'Database',
          document: 'Document'
        };
        this.addNode({ type: t, label: defaults[t] || 'Node' });
      } else if (btn.dataset.action === 'auto-layout') {
        this.autoLayout();
      }
    });

    this._svg.addEventListener('pointerdown', (e) => this._onPointerDown(e));
    window.addEventListener('pointermove', (e) => this._onPointerMove(e));
    window.addEventListener('pointerup', () => this._onPointerUp());

    this._svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.08 : 0.92;
      const rect = this._svg.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const nextScale = Math.min(2.5, Math.max(0.25, this._viewport.scale * factor));
      const ratio = nextScale / this._viewport.scale;
      this._viewport.x = cx - (cx - this._viewport.x) * ratio;
      this._viewport.y = cy - (cy - this._viewport.y) * ratio;
      this._viewport.scale = nextScale;
      this._applyViewport();
      this._updateContextPad();
    }, { passive: false });

    this._svg.addEventListener('dblclick', (e) => {
      const target = e.target.closest('[data-id]');
      if (!target) return;
      this._openInlineEditor(target.dataset.id);
    });

    this._contextPad.addEventListener('click', (e) => {
      const colorBtn = e.target.closest('[data-pad-color]');
      if (colorBtn && this._selectedId) {
        const node = this._findNode(this._selectedId);
        if (node) {
          this.updateNode(node.id, { color: colorBtn.dataset.padColor });
        }
        return;
      }

      const btn = e.target.closest('[data-pad-action]');
      if (!btn || !this._selectedId) return;
      const act = btn.dataset.padAction;
      const node = this._findNode(this._selectedId);

      if (act === 'delete') {
        this.deleteElement(this._selectedId);
        return;
      }
      if (!node) return;

      if (act === 'edit') {
        this._openInlineEditor(node.id);
      } else if (act === 'append-process' || act === 'append-decision') {
        const type = act === 'append-decision' ? 'decision' : 'process';
        const added = this.addNode({
          type,
          label: type === 'decision' ? 'Condition?' : 'Next Step',
          x: node.x + node.width + 80,
          y: node.y
        });
        this.addEdge(node.id, added.id);
      } else if (act === 'connect') {
        this._setActiveTool('connect', node.id);
      }
    });

    window.addEventListener('keydown', (e) => {
      if (this._container.offsetParent === null) return;
      if (document.activeElement === this._editorEl) return;
      if (document.activeElement && [ 'INPUT', 'TEXTAREA', 'SELECT' ].includes(document.activeElement.tagName)) return;

      if ((e.key === 'Delete' || e.key === 'Backspace') && this._selectedId) {
        e.preventDefault();
        this.deleteElement(this._selectedId);
      } else if (e.key.toLowerCase() === 'e' && this._selectedId) {
        e.preventDefault();
        this._openInlineEditor(this._selectedId);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) this.redo();
        else this.undo();
      }
    });
  }

  _setActiveTool(tool, connectSourceId = null) {
    this._activeTool = tool;
    this._connectSourceId = connectSourceId;
    this._palette.querySelectorAll('.fd-pal-btn[data-tool]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tool === tool);
    });
    this._svg.style.cursor = tool === 'connect' ? 'crosshair' : 'grab';
  }

  _screenToWorld(clientX, clientY) {
    const rect = this._svg.getBoundingClientRect();
    return {
      x: (clientX - rect.left - this._viewport.x) / this._viewport.scale,
      y: (clientY - rect.top - this._viewport.y) / this._viewport.scale
    };
  }

  _onPointerDown(e) {
    if (e.button !== 0) return;
    const itemEl = e.target.closest('[data-id]');
    if (itemEl) {
      const id = itemEl.dataset.id;
      const node = this._findNode(id);

      if (this._activeTool === 'connect' && node) {
        if (!this._connectSourceId) {
          this._connectSourceId = id;
          this._select(id);
        } else if (this._connectSourceId !== id) {
          this.addEdge(this._connectSourceId, id);
          this._setActiveTool('select');
        }
        return;
      }

      this._select(id);
      if (node) {
        this._drag = {
          kind: 'node',
          id,
          startWorld: this._screenToWorld(e.clientX, e.clientY),
          origX: node.x,
          origY: node.y,
          snapshot: structuredClone(this._state),
          moved: false
        };
      }
      return;
    }

    this._select(null);
    this._drag = {
      kind: 'pan',
      startX: e.clientX,
      startY: e.clientY,
      origVX: this._viewport.x,
      origVY: this._viewport.y
    };
    this._svg.style.cursor = 'grabbing';
  }

  _onPointerMove(e) {
    if (!this._drag) return;
    if (this._drag.kind === 'pan') {
      this._viewport.x = this._drag.origVX + (e.clientX - this._drag.startX);
      this._viewport.y = this._drag.origVY + (e.clientY - this._drag.startY);
      this._applyViewport();
      return;
    }
    const world = this._screenToWorld(e.clientX, e.clientY);
    const dx = world.x - this._drag.startWorld.x;
    const dy = world.y - this._drag.startWorld.y;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) this._drag.moved = true;
    const node = this._findNode(this._drag.id);
    if (node) {
      node.x = snapToGrid(this._drag.origX + dx);
      node.y = snapToGrid(this._drag.origY + dy);
    }
    this.render();
  }

  _onPointerUp() {
    if (!this._drag) return;
    if (this._drag.kind === 'pan') {
      this._svg.style.cursor = this._activeTool === 'connect' ? 'crosshair' : 'grab';
    } else if (this._drag.moved && this._drag.snapshot) {
      this._commandStack.push(this._drag.snapshot, this._state, 'Move node');
    }
    this._drag = null;
  }

  _select(id) {
    if (this._selectedId === id) {
      this._updateContextPad();
      return;
    }
    this._selectedId = id;
    this._svg.querySelectorAll('[data-id]').forEach((g) => {
      const gid = g.dataset.id;
      const isSel = gid === id;
      const node = this._findNode(gid);
      if (node) {
        const spec = getColorSpec(node.color);
        g.querySelectorAll('rect, polygon, path, ellipse').forEach((shape) => {
          shape.setAttribute('stroke', isSel ? '#1d4ed8' : spec.stroke);
          shape.setAttribute('stroke-width', isSel ? '2.5' : '1.75');
        });
      }
    });
    this._updateContextPad();
    this._emit('selection.changed', { selectedId: id });
  }

  _updateContextPad() {
    if (!this._selectedId) {
      this._contextPad.classList.add('hidden');
      return;
    }
    const node = this._findNode(this._selectedId);
    if (!node) {
      this._contextPad.classList.add('hidden');
      return;
    }
    const sx = (node.x + node.width + 8) * this._viewport.scale + this._viewport.x;
    const sy = node.y * this._viewport.scale + this._viewport.y;
    this._contextPad.style.left = `${Math.max(76, sx)}px`;
    this._contextPad.style.top = `${Math.max(16, sy)}px`;
    const colorSwatches = FLOW_NODE_COLORS.map((c) => `
      <button type="button"
        class="fd-color-swatch${node.color === c.id ? ' active' : ''}"
        data-pad-color="${c.id}"
        title="${c.name || c.id}"
        aria-label="Set color to ${c.name || c.id}"
        style="background:${c.fill};border-color:${c.stroke};"></button>
    `).join('');
    this._contextPad.innerHTML = `
      <div class="fd-pad-row">
        <button type="button" data-pad-action="edit" title="Edit label (Double-click or E)">✎</button>
        <button type="button" data-pad-action="append-process" title="Append Process">+▭</button>
        <button type="button" data-pad-action="append-decision" title="Append Decision">+◇</button>
        <button type="button" data-pad-action="connect" title="Connect">→</button>
        <button type="button" data-pad-action="delete" title="Delete">✕</button>
      </div>
      <div class="fd-color-swatches" role="group" aria-label="Node color palette">
        ${colorSwatches}
      </div>
    `;
    this._contextPad.classList.remove('hidden');
  }

  _openInlineEditor(id) {
    const node = this._findNode(id);
    const edge = this._state.edges.find((e) => e.id === id);
    if (!node && !edge) return;

    const currentText = node ? node.label : edge.label;
    let wx = 100;
    let wy = 100;
    if (node) {
      wx = node.x;
      wy = node.y;
    } else {
      const from = this._findNode(edge.fromId);
      const to = this._findNode(edge.toId);
      if (from && to) {
        wx = (from.x + to.x) / 2;
        wy = (from.y + to.y) / 2;
      }
    }

    this._editorEl.value = currentText || '';
    this._editorEl.style.left = `${wx * this._viewport.scale + this._viewport.x}px`;
    this._editorEl.style.top = `${wy * this._viewport.scale + this._viewport.y}px`;
    this._editorEl.style.width = `${Math.max(130, (node?.width || 130) * this._viewport.scale)}px`;
    this._editorEl.style.height = '38px';
    this._editorEl.classList.remove('hidden');
    this._editorEl.focus();
    this._editorEl.select();

    const commit = () => {
      const nextText = this._editorEl.value.trim();
      this._editorEl.classList.add('hidden');
      this._editorEl.onblur = null;
      this._editorEl.onkeydown = null;
      if (nextText === currentText) return;
      this._commitMutation('Edit label', () => {
        if (node) node.label = nextText || node.label;
        else if (edge) edge.label = nextText;
      });
    };

    this._editorEl.onblur = commit;
    this._editorEl.onkeydown = (ev) => {
      if (ev.key === 'Enter' && !ev.shiftKey) {
        ev.preventDefault();
        commit();
      } else if (ev.key === 'Escape') {
        this._editorEl.classList.add('hidden');
        this._editorEl.onblur = null;
      }
    };
  }

  _findNode(id) {
    return this._state.nodes.find((n) => n.id === id) || null;
  }

  _commitMutation(label, mutator) {
    const prev = structuredClone(this._state);
    mutator();
    this._commandStack.push(prev, this._state, label);
    this.render();
    this._updateContextPad();
  }

  getState() {
    return structuredClone(this._state);
  }

  setState(nextState, { recordHistory = true, label = 'External update' } = {}) {
    const prev = structuredClone(this._state);
    this._state = structuredClone(nextState);
    if (recordHistory) {
      this._commandStack.push(prev, this._state, label);
    }
    this.render();
    this._updateContextPad();
  }

  async createDiagram(options = {}) {
    this._state = createEmptyFlowDiagram(options);
    this._selectedId = null;
    this._commandStack.clear();
    this.render();
    this.zoom('fit-viewport');
    this._emit('commandStack.changed', { action: 'create' });
    return { warnings: [] };
  }

  async importJSON(jsonOrObj) {
    const parsed = typeof jsonOrObj === 'string' ? JSON.parse(jsonOrObj) : structuredClone(jsonOrObj);
    if (!parsed || parsed.schema !== 'flow-diagram/1.0' || !Array.isArray(parsed.nodes)) {
      throw new Error('Invalid Flow Diagram JSON: expected schema "flow-diagram/1.0" with nodes array.');
    }
    this._state = {
      schema: 'flow-diagram/1.0',
      metadata: { title: parsed.metadata?.title || 'Flow Diagram' },
      nodes: parsed.nodes.map((n) => ({ ...n })),
      edges: Array.isArray(parsed.edges) ? parsed.edges.map((e) => ({ ...e })) : []
    };
    this._selectedId = null;
    this._commandStack.clear();
    this.render();
    this.zoom('fit-viewport');
    this._emit('commandStack.changed', { action: 'import' });
    return { warnings: [] };
  }

  async saveJSON({ format = true } = {}) {
    return { json: JSON.stringify(this._state, null, format ? 2 : 0) };
  }

  async saveSVG() {
    const clone = this._svg.cloneNode(true);
    const vp = clone.querySelector('.fd-viewport');
    const bounds = this._computeContentBounds();
    const pad = 40;
    const vx = bounds.minX - pad;
    const vy = bounds.minY - pad;
    const vw = Math.max(400, bounds.maxX - bounds.minX + pad * 2);
    const vh = Math.max(300, bounds.maxY - bounds.minY + pad * 2);

    if (vp) vp.setAttribute('transform', 'translate(0,0) scale(1)');
    clone.setAttribute('xmlns', SVG_NS);
    clone.setAttribute('viewBox', `${vx} ${vy} ${vw} ${vh}`);
    clone.setAttribute('width', String(Math.round(vw)));
    clone.setAttribute('height', String(Math.round(vh)));

    const bgRect = document.createElementNS(SVG_NS, 'rect');
    bgRect.setAttribute('x', String(vx));
    bgRect.setAttribute('y', String(vy));
    bgRect.setAttribute('width', String(vw));
    bgRect.setAttribute('height', String(vh));
    bgRect.setAttribute('fill', '#ffffff');
    clone.insertBefore(bgRect, clone.firstChild);

    return { svg: new XMLSerializer().serializeToString(clone) };
  }

  addNode({ type = 'process', label = 'Process', x = null, y = null, color = null }) {
    const maxX = this._state.nodes.reduce((m, n) => Math.max(m, n.x + n.width), 80);
    const defaultColors = {
      terminator: 'emerald',
      process: 'blue',
      decision: 'amber',
      io: 'blue',
      subprocess: 'purple',
      database: 'slate',
      document: 'rose'
    };
    const dims = {
      terminator: { w: 140, h: 60 },
      decision: { w: 120, h: 100 },
      database: { w: 140, h: 80 }
    };
    const d = dims[type] || { w: 160, h: 80 };

    const node = {
      id: uid('node'),
      type,
      label,
      x: snapToGrid(x ?? maxX + 60),
      y: snapToGrid(y ?? 200),
      width: d.w,
      height: d.h,
      color: color || defaultColors[type] || 'blue'
    };

    this._commitMutation(`Add ${type}`, () => {
      this._state.nodes.push(node);
    });
    this._select(node.id);
    return structuredClone(node);
  }

  updateNode(id, patch = {}) {
    const node = this._findNode(id);
    if (!node) throw new Error(`Node "${id}" not found`);
    this._commitMutation(`Update ${id}`, () => {
      if (patch.label !== undefined) node.label = String(patch.label);
      if (patch.type !== undefined) node.type = patch.type;
      if (patch.color !== undefined) node.color = patch.color;
      if (patch.x !== undefined) node.x = snapToGrid(patch.x);
      if (patch.y !== undefined) node.y = snapToGrid(patch.y);
    });
    return structuredClone(node);
  }

  getGridSize() {
    return GRID_SIZE;
  }

  snapAllToGrid() {
    this._commitMutation('Snap all nodes to grid', () => {
      for (const n of this._state.nodes) {
        n.x = snapToGrid(n.x);
        n.y = snapToGrid(n.y);
        n.width = Math.max(80, snapToGrid(n.width || 160));
        n.height = Math.max(40, snapToGrid(n.height || 80));
      }
    });
    return { gridSize: GRID_SIZE, snappedCount: this._state.nodes.length };
  }

  addEdge(fromId, toId, label = '') {
    if (!this._findNode(fromId) || !this._findNode(toId)) {
      throw new Error('Both source and target nodes must exist');
    }
    const edge = { id: uid('edge'), fromId, toId, label };
    this._commitMutation('Connect nodes', () => {
      this._state.edges.push(edge);
    });
    return structuredClone(edge);
  }

  deleteElement(id) {
    this._commitMutation(`Delete ${id}`, () => {
      this._state.nodes = this._state.nodes.filter((n) => n.id !== id);
      this._state.edges = this._state.edges.filter((e) => e.id !== id && e.fromId !== id && e.toId !== id);
    });
    if (this._selectedId === id) this._select(null);
  }

  autoLayout() {
    this._commitMutation('Align flow diagram to mosaic grid', () => {
      const nodes = this._state.nodes;
      if (nodes.length === 0) return;

      // 1. Snap every node's position and size to the 20px mosaic grid while preserving user placement/orientation
      for (const n of nodes) {
        n.width = Math.max(80, snapToGrid(n.width || 160));
        n.height = Math.max(40, snapToGrid(n.height || 80));
        n.x = snapToGrid(n.x);
        n.y = snapToGrid(n.y);
      }

      // 2. Align nearly-collinear horizontal rows and vertical columns without changing placement or orientation
      const ALIGN_TOLERANCE = GRID_SIZE;
      const byY = [ ...nodes ].sort((a, b) => (a.y + a.height / 2) - (b.y + b.height / 2));
      const rowClusters = [];
      for (const n of byY) {
        const cy = n.y + n.height / 2;
        const last = rowClusters[rowClusters.length - 1];
        if (last && Math.abs(cy - last.anchorCy) <= ALIGN_TOLERANCE) {
          last.items.push(n);
        } else {
          rowClusters.push({ anchorCy: cy, items: [ n ] });
        }
      }
      for (const cluster of rowClusters) {
        if (cluster.items.length < 2) continue;
        const avgCy = cluster.items.reduce((s, n) => s + (n.y + n.height / 2), 0) / cluster.items.length;
        const snappedCy = snapToGrid(avgCy);
        for (const n of cluster.items) {
          n.y = snapToGrid(snappedCy - n.height / 2);
        }
      }

      const byX = [ ...nodes ].sort((a, b) => (a.x + a.width / 2) - (b.x + b.width / 2));
      const colClusters = [];
      for (const n of byX) {
        const cx = n.x + n.width / 2;
        const last = colClusters[colClusters.length - 1];
        if (last && Math.abs(cx - last.anchorCx) <= ALIGN_TOLERANCE) {
          last.items.push(n);
        } else {
          colClusters.push({ anchorCx: cx, items: [ n ] });
        }
      }
      for (const cluster of colClusters) {
        if (cluster.items.length < 2) continue;
        const avgCx = cluster.items.reduce((s, n) => s + (n.x + n.width / 2), 0) / cluster.items.length;
        const snappedCx = snapToGrid(avgCx);
        for (const n of cluster.items) {
          n.x = snapToGrid(snappedCx - n.width / 2);
        }
      }

      // 3. Gently resolve any overlapping bounding boxes along their existing relative axis (min 20px gutter)
      const GUTTER = GRID_SIZE;
      for (let pass = 0; pass < 6; pass++) {
        let adjusted = false;
        for (let i = 0; i < nodes.length; i++) {
          for (let j = i + 1; j < nodes.length; j++) {
            const a = nodes[i];
            const b = nodes[j];
            const overlapX = Math.min(a.x + a.width + GUTTER, b.x + b.width + GUTTER) - Math.max(a.x, b.x);
            const overlapY = Math.min(a.y + a.height + GUTTER, b.y + b.height + GUTTER) - Math.max(a.y, b.y);
            if (overlapX > 0 && overlapY > 0) {
              const dx = (b.x + b.width / 2) - (a.x + a.width / 2);
              const dy = (b.y + b.height / 2) - (a.y + a.height / 2);
              if (Math.abs(dx) >= Math.abs(dy)) {
                const shift = Math.max(GRID_SIZE, snapToGrid(overlapX));
                if (dx >= 0) b.x = snapToGrid(b.x + shift);
                else a.x = snapToGrid(a.x + shift);
              } else {
                const shift = Math.max(GRID_SIZE, snapToGrid(overlapY));
                if (dy >= 0) b.y = snapToGrid(b.y + shift);
                else a.y = snapToGrid(a.y + shift);
              }
              adjusted = true;
            }
          }
        }
        if (!adjusted) break;
      }
    });
    this.zoom('fit-viewport');
  }

  undo() {
    return this._commandStack.undo((s) => {
      this._state = s;
      this.render();
      this._updateContextPad();
    });
  }

  redo() {
    return this._commandStack.redo((s) => {
      this._state = s;
      this.render();
      this._updateContextPad();
    });
  }

  zoom(arg) {
    if (arg === 'fit-viewport') {
      const rect = this._svg.getBoundingClientRect();
      const w = rect.width || 1000;
      const h = rect.height || 700;
      const b = this._computeContentBounds();
      const bw = Math.max(200, b.maxX - b.minX + 120);
      const bh = Math.max(200, b.maxY - b.minY + 120);
      const scale = Math.min(1.15, Math.max(0.35, Math.min((w - 100) / bw, (h - 100) / bh)));
      this._viewport.scale = scale;
      this._viewport.x = (w - bw * scale) / 2 - (b.minX - 60) * scale;
      this._viewport.y = (h - bh * scale) / 2 - (b.minY - 60) * scale;
      this._applyViewport();
      this._updateContextPad();
      return scale;
    }
    if (typeof arg === 'number') {
      this._viewport.scale = Math.min(2.5, Math.max(0.25, arg));
      this._applyViewport();
      this._updateContextPad();
      return this._viewport.scale;
    }
    return this._viewport.scale;
  }

  _computeContentBounds() {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of this._state.nodes) {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + n.width);
      maxY = Math.max(maxY, n.y + n.height);
    }
    if (!Number.isFinite(minX)) return { minX: 50, minY: 50, maxX: 900, maxY: 600 };
    return { minX, minY, maxX, maxY };
  }

  _applyViewport() {
    const vp = this._svg.querySelector('.fd-viewport');
    if (vp) {
      vp.setAttribute('transform', `translate(${this._viewport.x}, ${this._viewport.y}) scale(${this._viewport.scale})`);
    }
    if (this._root) {
      const minor = GRID_SIZE * this._viewport.scale;
      const major = minor * 5;
      const ox = `${this._viewport.x}px`;
      const oy = `${this._viewport.y}px`;
      this._root.style.backgroundSize = `${minor}px ${minor}px, ${minor}px ${minor}px, ${major}px ${major}px, ${major}px ${major}px`;
      this._root.style.backgroundPosition = `${ox} ${oy}, ${ox} ${oy}, ${ox} ${oy}, ${ox} ${oy}`;
    }
  }

  _renderNodeShape(node, spec, selected) {
    const { x, y, width: w, height: h, type } = node;
    const stroke = selected ? '#1d4ed8' : spec.stroke;
    const sw = selected ? 2.5 : 1.75;

    if (type === 'terminator') {
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${spec.fill}" stroke="${stroke}" stroke-width="${sw}" />`;
    }
    if (type === 'decision') {
      const cx = x + w / 2;
      const cy = y + h / 2;
      return `<polygon points="${cx},${y} ${x + w},${cy} ${cx},${y + h} ${x},${cy}" fill="${spec.fill}" stroke="${stroke}" stroke-width="${sw}" />`;
    }
    if (type === 'io') {
      const skew = 16;
      return `<polygon points="${x + skew},${y} ${x + w},${y} ${x + w - skew},${y + h} ${x},${y + h}" fill="${spec.fill}" stroke="${stroke}" stroke-width="${sw}" />`;
    }
    if (type === 'subprocess') {
      return `
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${spec.fill}" stroke="${stroke}" stroke-width="${sw}" />
        <line x1="${x + 12}" y1="${y}" x2="${x + 12}" y2="${y + h}" stroke="${stroke}" stroke-width="${sw}" />
        <line x1="${x + w - 12}" y1="${y}" x2="${x + w - 12}" y2="${y + h}" stroke="${stroke}" stroke-width="${sw}" />
      `;
    }
    if (type === 'database') {
      const ry = 10;
      return `
        <path d="M ${x} ${y + ry} L ${x} ${y + h - ry} A ${w / 2} ${ry} 0 0 0 ${x + w} ${y + h - ry} L ${x + w} ${y + ry} Z" fill="${spec.fill}" stroke="${stroke}" stroke-width="${sw}" />
        <ellipse cx="${x + w / 2}" cy="${y + ry}" rx="${w / 2}" ry="${ry}" fill="${spec.fill}" stroke="${stroke}" stroke-width="${sw}" />
      `;
    }
    if (type === 'document') {
      return `<path d="M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h - 12} Q ${x + w * 0.75} ${y + h - 24}, ${x + w / 2} ${y + h - 10} T ${x} ${y + h - 10} Z" fill="${spec.fill}" stroke="${stroke}" stroke-width="${sw}" />`;
    }
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${spec.fill}" stroke="${stroke}" stroke-width="${sw}" />`;
  }

  render() {
    this._svg.innerHTML = '';

    const defs = document.createElementNS(SVG_NS, 'defs');
    defs.innerHTML = `
      <marker id="fd-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto" markerUnits="strokeWidth">
        <path d="M0,0 L0,6 L9,3 z" fill="#334155" />
      </marker>
    `;
    this._svg.appendChild(defs);

    const vp = document.createElementNS(SVG_NS, 'g');
    vp.setAttribute('class', 'fd-viewport');
    vp.setAttribute('transform', `translate(${this._viewport.x}, ${this._viewport.y}) scale(${this._viewport.scale})`);
    this._svg.appendChild(vp);

    // Edges
    for (const edge of this._state.edges) {
      const from = this._findNode(edge.fromId);
      const to = this._findNode(edge.toId);
      if (!from || !to) continue;
      const { x1, y1, x2, y2 } = getAnchorPoints(from, to);
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const selected = this._selectedId === edge.id;

      const g = document.createElementNS(SVG_NS, 'g');
      g.setAttribute('data-id', edge.id);
      g.style.cursor = 'pointer';
      g.innerHTML = `
        <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${selected ? '#2563eb' : '#334155'}" stroke-width="${selected ? 2.5 : 1.75}" marker-end="url(#fd-arrow)" />
        ${edge.label ? `<rect x="${mx - 20}" y="${my - 11}" width="40" height="18" rx="4" fill="#ffffff" fill-opacity="0.9" /><text x="${mx}" y="${my + 2}" text-anchor="middle" font-size="11" font-weight="600" fill="#1e293b" font-family="sans-serif">${escapeXml(edge.label)}</text>` : ''}
      `;
      vp.appendChild(g);
    }

    // Nodes
    for (const node of this._state.nodes) {
      const spec = getColorSpec(node.color);
      const selected = this._selectedId === node.id;
      const g = document.createElementNS(SVG_NS, 'g');
      g.setAttribute('data-id', node.id);
      g.setAttribute('data-flow-type', node.type);
      g.style.cursor = 'move';
      g.innerHTML = `
        ${this._renderNodeShape(node, spec, selected)}
        <text x="${node.x + node.width / 2}" y="${node.y + node.height / 2 + 4}" text-anchor="middle" font-size="12.5" font-weight="600" fill="${spec.text}" font-family="sans-serif">${escapeXml(node.label)}</text>
      `;
      vp.appendChild(g);
    }
  }
}
