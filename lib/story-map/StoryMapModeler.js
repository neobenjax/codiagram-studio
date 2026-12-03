import CommandStack from './CommandStack.js';
import {
  LEVEL_COLORS,
  DEFAULT_LEVEL_COLORS,
  createEmptyStoryMap
} from './SampleStoryMap.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const STORY_POINTS_CYCLE = [ null, 1, 2, 3, 5, 8, 13 ];
const GRID_SIZE = 20;
const COL_W = 180;
const CARD_H = 80;
const STEP_GAP_X = 20;
const ACT_GAP_X = 40;
const START_X = 100;

function calcActivityWidth(span) {
  const safeSpan = Math.max(1, Math.round(span || 1));
  return snapToGrid(safeSpan * COL_W + (safeSpan - 1) * STEP_GAP_X);
}

function snapToGrid(value) {
  return Math.round(Number(value || 0) / GRID_SIZE) * GRID_SIZE;
}

function uid(prefix) {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function getColorSpec(colorId) {
  return LEVEL_COLORS.find((c) => c.id === colorId) || LEVEL_COLORS[0];
}

function wrapTextLines(text, maxChars = 20) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (words.length === 0) return [ '' ];
  const lines = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if ((current + ' ' + w).length <= maxChars) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 4);
}

export default class StoryMapModeler {
  constructor(options = {}) {
    this._container = typeof options.container === 'string'
      ? document.querySelector(options.container)
      : options.container;

    if (!this._container) {
      throw new Error('StoryMapModeler requires a valid container element');
    }

    this._listeners = new Map();
    this._state = createEmptyStoryMap();
    this._selectedId = null;
    this._activeTool = 'select'; // 'select' | 'connect'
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

  // EventEmitter API (matches bpmn-js)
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
        console.error(`[StoryMapModeler] listener error on ${event}:`, err);
      }
    }
  }

  // Service locator API (matches bpmn-js modeler.get(...))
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
    throw new Error(`Unknown StoryMap service: ${service}`);
  }

  _initDOM() {
    this._container.innerHTML = '';
    this._root = document.createElement('div');
    this._root.className = 'usm-root';
    this._root.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden;background-color:#f8fafc;user-select:none;';

    // Top Level Color Bar (enforces fixed horizontal color per hierarchy level)
    this._levelBar = document.createElement('div');
    this._levelBar.className = 'usm-level-bar';
    this._root.appendChild(this._levelBar);

    // Left Palette (mirrors bpmn-js .djs-palette)
    this._palette = document.createElement('div');
    this._palette.className = 'usm-palette';
    this._palette.innerHTML = `
      <button type="button" class="usm-pal-btn active" data-tool="select" title="Select / Pan (V)">↖<span>Select</span></button>
      <div class="usm-pal-sep"></div>
      <button type="button" class="usm-pal-btn" data-action="add-activity" title="Add Activity (Level 1)">▤<span>Activity</span></button>
      <button type="button" class="usm-pal-btn" data-action="add-step" title="Add Step / Epic (Level 2)">▥<span>Step</span></button>
      <button type="button" class="usm-pal-btn" data-action="add-detail" title="Add Detail / Story (Level 3)">❏<span>Detail</span></button>
      <div class="usm-pal-sep"></div>
      <button type="button" class="usm-pal-btn" data-action="add-release" title="Add Release Slice Line">―<span>Release</span></button>
      <button type="button" class="usm-pal-btn" data-action="add-frame" title="Add Miro Frame">▢<span>Frame</span></button>
      <button type="button" class="usm-pal-btn" data-action="add-label" title="Add Text Label">T<span>Label</span></button>
      <button type="button" class="usm-pal-btn" data-tool="connect" title="Connect Cards with Arrow">↗<span>Connect</span></button>
      <div class="usm-pal-sep"></div>
      <button type="button" class="usm-pal-btn" data-action="auto-layout" title="Auto-arrange Story Map Grid">⊞<span>Layout</span></button>
    `;
    this._root.appendChild(this._palette);

    // SVG Canvas
    this._svg = document.createElementNS(SVG_NS, 'svg');
    this._svg.setAttribute('class', 'usm-svg');
    this._svg.style.cssText = 'width:100%;height:100%;display:block;cursor:grab;';
    this._root.appendChild(this._svg);

    // Context Pad (floating near selected card)
    this._contextPad = document.createElement('div');
    this._contextPad.className = 'usm-context-pad hidden';
    this._root.appendChild(this._contextPad);

    // Inline editor overlay
    this._editorEl = document.createElement('textarea');
    this._editorEl.className = 'usm-inline-editor hidden';
    this._root.appendChild(this._editorEl);

    this._container.appendChild(this._root);
    this._renderLevelBar();
  }

  _renderLevelBar() {
    const levels = [
      { key: 'activity', label: 'L1 Activities' },
      { key: 'step', label: 'L2 Steps' },
      { key: 'detail', label: 'L3 Details' }
    ];

    const activeColors = {
      activity: this._state.levelColors.activity || DEFAULT_LEVEL_COLORS.activity,
      step: this._state.levelColors.step || DEFAULT_LEVEL_COLORS.step,
      detail: this._state.levelColors.detail || DEFAULT_LEVEL_COLORS.detail
    };

    this._levelBar.innerHTML = '<span class="usm-level-bar-title">Level Colors (Unique per Row):</span>' +
      levels.map((lvl) => {
        const currentId = activeColors[lvl.key];
        const swatches = LEVEL_COLORS.map((c) => {
          const usedByOther = levels.find((other) => other.key !== lvl.key && activeColors[other.key] === c.id);
          const isBlocked = Boolean(usedByOther);
          const title = isBlocked
            ? `${c.name} (blocked — already used by ${usedByOther.label})`
            : `${lvl.label}: ${c.name}`;
          return `
          <button type="button"
            class="usm-swatch ${c.id === currentId ? 'active' : ''}${isBlocked ? ' blocked' : ''}"
            data-level="${lvl.key}"
            data-color="${c.id}"
            ${isBlocked ? 'disabled aria-disabled="true"' : ''}
            title="${title}"
            style="background:${c.fill};border-color:${c.border};"></button>
        `;
        }).join('');
        return `<div class="usm-level-group"><span class="usm-level-name">${lvl.label}</span><div class="usm-swatches">${swatches}</div></div>`;
      }).join('');
  }

  _bindEvents() {

    // Level color picker
    this._levelBar.addEventListener('click', (e) => {
      const btn = e.target.closest('.usm-swatch');
      if (!btn || btn.disabled || btn.classList.contains('blocked')) return;
      this.setLevelColor(btn.dataset.level, btn.dataset.color);
    });

    // Palette clicks
    this._palette.addEventListener('click', (e) => {
      const btn = e.target.closest('.usm-pal-btn');
      if (!btn) return;
      const tool = btn.dataset.tool;
      const action = btn.dataset.action;
      if (tool) {
        this._setActiveTool(tool);
      } else if (action === 'add-activity') {
        this.addCard({ level: 'activity', text: 'New Activity' });
      } else if (action === 'add-step') {
        const selected = this._findCard(this._selectedId);
        const parentId = selected?.level === 'activity' ? selected.id : (this._state.cards.find((c) => c.level === 'activity')?.id || null);
        this.addCard({ level: 'step', text: 'New Step', parentId });
      } else if (action === 'add-detail') {
        const selected = this._findCard(this._selectedId);
        const parentId = selected?.level === 'step' ? selected.id : (this._state.cards.find((c) => c.level === 'step')?.id || null);
        this.addCard({ level: 'detail', text: 'New User Story', parentId });
      } else if (action === 'add-release') {
        const maxRelY = this._state.releases.reduce((m, r) => Math.max(m, r.y), 480);
        this.addRelease(`Release ${this._state.releases.length + 1}`, maxRelY + 150);
      } else if (action === 'add-frame') {
        this.addFrame({ title: 'New Frame', x: 80, y: 90, width: 420, height: 260 });
      } else if (action === 'add-label') {
        this.addLabel({ text: 'Section Note', x: 120, y: 80 });
      } else if (action === 'auto-layout') {
        this.autoLayout();
      }
    });

    // SVG pointer interactions
    this._svg.addEventListener('pointerdown', (e) => this._onPointerDown(e));
    window.addEventListener('pointermove', (e) => this._onPointerMove(e));
    window.addEventListener('pointerup', (e) => this._onPointerUp(e));

    // Wheel zoom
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

    // Double-click to inline edit
    this._svg.addEventListener('dblclick', (e) => {
      const target = e.target.closest('[data-id]');
      if (!target) return;
      this._openInlineEditor(target.dataset.id);
    });

    // Context pad actions
    this._contextPad.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pad-action]');
      if (!btn || !this._selectedId) return;
      const act = btn.dataset.padAction;
      const card = this._findCard(this._selectedId);
      if (!card) {
        if (act === 'delete') this.deleteElement(this._selectedId);
        return;
      }

      if (act === 'edit') {
        this._openInlineEditor(card.id);
      } else if (act === 'move-col-left' && card.level === 'activity') {
        this.moveActivityColumn(card.id, { direction: 'left' });
      } else if (act === 'move-col-right' && card.level === 'activity') {
        this.moveActivityColumn(card.id, { direction: 'right' });
      } else if (act === 'shrink-activity' && card.level === 'activity') {
        try {
          this.resizeActivity(card.id, { delta: -1 });
        } catch { /* min span reached */ }
      } else if (act === 'grow-activity' && card.level === 'activity') {
        this.resizeActivity(card.id, { delta: 1 });
      } else if (act === 'add-child') {
        if (card.level === 'activity') {
          this.addCard({ level: 'step', text: 'New Step', parentId: card.id });
        } else if (card.level === 'step') {
          this.addCard({ level: 'detail', text: 'New User Story', parentId: card.id });
        } else {
          this.addCard({ level: 'detail', text: 'Next User Story', parentId: card.parentId, x: card.x, y: card.y + 105 });
        }
      } else if (act === 'cycle-sp') {
        const idx = STORY_POINTS_CYCLE.indexOf(card.storyPoints ?? null);
        const nextSp = STORY_POINTS_CYCLE[(idx + 1) % STORY_POINTS_CYCLE.length];
        this.updateCard(card.id, { storyPoints: nextSp });
      } else if (act === 'toggle-risky') {
        this.updateCard(card.id, { risky: !card.risky });
      } else if (act === 'vote') {
        this.updateCard(card.id, { votes: (card.votes || 0) + 1 });
      } else if (act === 'connect') {
        this._setActiveTool('connect', card.id);
      } else if (act === 'delete') {
        this.deleteElement(card.id);
      }
    });

    // Keyboard shortcuts inside container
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
    this._palette.querySelectorAll('.usm-pal-btn[data-tool]').forEach((btn) => {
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
    const resizeEl = e.target.closest('[data-resize-frame]');
    const resizeActEl = e.target.closest('[data-resize-activity]');

    if (resizeActEl) {
      const act = this._findCard(resizeActEl.dataset.resizeActivity);
      if (act && act.level === 'activity') {
        this._select(act.id);
        this._drag = {
          kind: 'resize-activity',
          id: act.id,
          startWorld: this._screenToWorld(e.clientX, e.clientY),
          origSpan: this._getActivitySpan(act),
          minSpan: this._getActivityMinSpan(act.id),
          snapshot: structuredClone(this._state),
          moved: false
        };
      }
      return;
    }

    if (resizeEl) {
      const frame = this._state.frames.find((f) => f.id === resizeEl.dataset.resizeFrame);
      if (frame) {
        this._drag = {
          kind: 'resize-frame',
          id: frame.id,
          startWorld: this._screenToWorld(e.clientX, e.clientY),
          origW: frame.width,
          origH: frame.height,
          snapshot: structuredClone(this._state)
        };
      }
      return;
    }

    if (itemEl) {
      const id = itemEl.dataset.id;
      if (this._activeTool === 'connect') {
        if (!this._connectSourceId) {
          this._connectSourceId = id;
          this._select(id);
        } else if (this._connectSourceId !== id) {
          this.addConnector(this._connectSourceId, id);
          this._setActiveTool('select');
        }
        return;
      }

      this._select(id);
      const world = this._screenToWorld(e.clientX, e.clientY);
      const card = this._findCard(id);
      const frame = this._state.frames.find((f) => f.id === id);
      const label = this._state.labels.find((l) => l.id === id);
      const release = this._state.releases.find((r) => r.id === id);

      if (card || frame || label || release) {
        const childPositions = new Map();
        if (card?.level === 'activity') {
          const { steps, details } = this._getActivityChildren(card.id);
          for (const child of [ ...steps, ...details ]) {
            childPositions.set(child.id, { x: child.x, y: child.y });
          }
        }
        this._drag = {
          kind: card ? 'card' : frame ? 'frame' : label ? 'label' : 'release',
          id,
          cardLevel: card?.level || null,
          childPositions,
          startWorld: world,
          origX: card?.x ?? frame?.x ?? label?.x ?? 0,
          origY: card?.y ?? frame?.y ?? label?.y ?? release?.y ?? 0,
          snapshot: structuredClone(this._state),
          moved: false
        };
      }
      return;
    }

    // Pan canvas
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

    if (this._drag.kind === 'card') {
      const card = this._findCard(this._drag.id);
      if (card) {
        const nextX = snapToGrid(this._drag.origX + dx);
        const nextY = card.level === 'activity' ? this._drag.origY : snapToGrid(this._drag.origY + dy);
        const deltaX = nextX - this._drag.origX;
        card.x = nextX;
        card.y = nextY;
        if (card.level === 'activity' && this._drag.childPositions) {
          for (const [ childId, origPos ] of this._drag.childPositions.entries()) {
            const child = this._findCard(childId);
            if (child) {
              child.x = snapToGrid(origPos.x + deltaX);
            }
          }
        }
      }
    } else if (this._drag.kind === 'resize-activity') {
      const act = this._findCard(this._drag.id);
      if (act) {
        const stepUnit = COL_W + STEP_GAP_X;
        const deltaSpan = Math.round(dx / stepUnit);
        const nextSpan = Math.max(this._drag.minSpan, this._drag.origSpan + deltaSpan);
        if (nextSpan !== this._getActivitySpan(act)) {
          this._applyActivitySpan(act, nextSpan);
          this._drag.moved = true;
        }
      }
    } else if (this._drag.kind === 'frame') {
      const frame = this._state.frames.find((f) => f.id === this._drag.id);
      if (frame) {
        frame.x = snapToGrid(this._drag.origX + dx);
        frame.y = snapToGrid(this._drag.origY + dy);
      }
    } else if (this._drag.kind === 'label') {
      const lbl = this._state.labels.find((l) => l.id === this._drag.id);
      if (lbl) {
        lbl.x = snapToGrid(this._drag.origX + dx);
        lbl.y = snapToGrid(this._drag.origY + dy);
      }
    } else if (this._drag.kind === 'release') {
      const rel = this._state.releases.find((r) => r.id === this._drag.id);
      if (rel) {
        rel.y = snapToGrid(this._drag.origY + dy);
      }
    } else if (this._drag.kind === 'resize-frame') {
      const frame = this._state.frames.find((f) => f.id === this._drag.id);
      if (frame) {
        frame.width = Math.max(180, snapToGrid(this._drag.origW + dx));
        frame.height = Math.max(120, snapToGrid(this._drag.origH + dy));
        this._drag.moved = true;
      }
    }

    this.render();
  }

  _onPointerUp() {
    if (!this._drag) return;
    if (this._drag.kind === 'pan') {
      this._svg.style.cursor = this._activeTool === 'connect' ? 'crosshair' : 'grab';
    } else if (this._drag.moved && this._drag.snapshot) {
      if (this._drag.kind === 'card' && this._drag.cardLevel === 'activity') {
        const ordered = this._getOrderedActivities();
        this._reflowActivityColumns(ordered);
        this.render();
      }
      this._commandStack.push(this._drag.snapshot, this._state, `Move ${this._drag.kind}`);
      this._updateContextPad();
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
      const card = this._findCard(gid);
      if (card) {
        const rect = g.querySelector('rect');
        if (rect) {
          const spec = getColorSpec(this._state.levelColors[card.level] || DEFAULT_LEVEL_COLORS[card.level]);
          rect.setAttribute('stroke', isSel ? '#2563eb' : spec.border);
          rect.setAttribute('stroke-width', isSel ? '2.5' : '1.5');
        }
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

    const card = this._findCard(this._selectedId);
    if (!card) {
      const release = this._state.releases.find((r) => r.id === this._selectedId);
      const frame = this._state.frames.find((f) => f.id === this._selectedId);
      const label = this._state.labels.find((l) => l.id === this._selectedId);
      const target = release || frame || label;
      if (!target) {
        this._contextPad.classList.add('hidden');
        return;
      }
      const sx = (target.x ?? 100) * this._viewport.scale + this._viewport.x;
      const sy = (target.y ?? 100) * this._viewport.scale + this._viewport.y;
      this._contextPad.style.left = `${Math.max(72, sx)}px`;
      this._contextPad.style.top = `${Math.max(52, sy - 38)}px`;
      this._contextPad.innerHTML = '<button type="button" data-pad-action="delete" title="Delete">✕ Delete</button>';
      this._contextPad.classList.remove('hidden');
      return;
    }

    const sx = (card.x + card.width + 8) * this._viewport.scale + this._viewport.x;
    const sy = card.y * this._viewport.scale + this._viewport.y;
    this._contextPad.style.left = `${Math.max(72, sx)}px`;
    this._contextPad.style.top = `${Math.max(52, sy)}px`;

    let activityControls = '';
    if (card.level === 'activity') {
      const ordered = this._getOrderedActivities();
      const idx = ordered.findIndex((a) => a.id === card.id);
      const span = this._getActivitySpan(card);
      const minSpan = this._getActivityMinSpan(card.id);
      activityControls = `
        <button type="button" data-pad-action="move-col-left" ${idx <= 0 ? 'disabled' : ''} title="Swap Activity column left (moves Steps & Stories together)">←</button>
        <button type="button" data-pad-action="move-col-right" ${idx < 0 || idx >= ordered.length - 1 ? 'disabled' : ''} title="Swap Activity column right (moves Steps & Stories together)">→</button>
        <button type="button" data-pad-action="shrink-activity" ${span <= minSpan ? 'disabled' : ''} title="Shrink Activity width by 1 step column (min: ${minSpan})">−W</button>
        <button type="button" data-pad-action="grow-activity" title="Enlarge Activity width by 1 step column (current: ${span})">+W</button>
      `;
    }

    this._contextPad.innerHTML = `
      ${activityControls}
      <button type="button" data-pad-action="edit" title="Edit text (Double-click or E)">✎</button>
      <button type="button" data-pad-action="add-child" title="Add child / next card">+</button>
      <button type="button" data-pad-action="cycle-sp" title="Cycle story points">SP</button>
      <button type="button" data-pad-action="toggle-risky" title="Toggle risky assumption">⚠</button>
      <button type="button" data-pad-action="vote" title="Vote (+1)">👍</button>
      <button type="button" data-pad-action="connect" title="Connect to another card">↗</button>
      <button type="button" data-pad-action="delete" title="Delete card">✕</button>
    `;
    this._contextPad.classList.remove('hidden');
  }

  _openInlineEditor(id) {
    const card = this._findCard(id);
    const release = this._state.releases.find((r) => r.id === id);
    const frame = this._state.frames.find((f) => f.id === id);
    const label = this._state.labels.find((l) => l.id === id);
    const item = card || release || frame || label;
    if (!item) return;

    const currentText = card ? card.text : release ? release.label : frame ? frame.title : label.text;
    const wx = card ? card.x : frame ? frame.x : label ? label.x : 80;
    const wy = card ? card.y : frame ? frame.y : label ? label.y - 16 : release.y - 16;
    const w = card ? card.width : 220;
    const h = card ? card.height : 36;

    this._editorEl.value = currentText;
    this._editorEl.style.left = `${wx * this._viewport.scale + this._viewport.x}px`;
    this._editorEl.style.top = `${wy * this._viewport.scale + this._viewport.y}px`;
    this._editorEl.style.width = `${Math.max(140, w * this._viewport.scale)}px`;
    this._editorEl.style.height = `${Math.max(34, h * this._viewport.scale)}px`;
    this._editorEl.classList.remove('hidden');
    requestAnimationFrame(() => {
      this._editorEl.focus();
      this._editorEl.select();
    });

    const commit = () => {
      const nextText = this._editorEl.value.trim();
      this._editorEl.classList.add('hidden');
      this._editorEl.onblur = null;
      this._editorEl.onkeydown = null;
      if (!nextText || nextText === currentText) return;
      this._commitMutation('Edit text', () => {
        if (card) card.text = nextText;
        else if (release) release.label = nextText;
        else if (frame) frame.title = nextText;
        else if (label) label.text = nextText;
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

  _findCard(id) {
    return this._state.cards.find((c) => c.id === id) || null;
  }

  _getOrderedActivities() {
    return this._state.cards
      .filter((c) => c.level === 'activity')
      .sort((a, b) => (a.x - b.x) || (a.y - b.y));
  }

  _getActivityChildren(activityId) {
    const steps = this._state.cards
      .filter((c) => c.level === 'step' && c.parentId === activityId)
      .sort((a, b) => (a.x - b.x) || (a.y - b.y));
    const stepIds = new Set(steps.map((s) => s.id));
    const details = this._state.cards.filter((c) => c.level === 'detail' && stepIds.has(c.parentId));
    return { steps, details };
  }

  _getActivityMinSpan(activityId) {
    const { steps } = this._getActivityChildren(activityId);
    return Math.max(1, steps.length);
  }

  _getActivitySpan(card) {
    if (!card || card.level !== 'activity') return 1;
    const minSpan = this._getActivityMinSpan(card.id);
    const derived = Number.isFinite(Number(card.columnSpan))
      ? Math.round(Number(card.columnSpan))
      : Math.max(1, Math.round(((card.width || COL_W) + STEP_GAP_X) / (COL_W + STEP_GAP_X)));
    return Math.max(minSpan, derived);
  }

  _applyActivitySpan(act, nextSpan) {
    const ordered = this._getOrderedActivities();
    act.columnSpan = Math.max(this._getActivityMinSpan(act.id), Math.round(nextSpan));
    act.width = calcActivityWidth(act.columnSpan);
    this._reflowActivityColumns(ordered);
  }

  _reflowActivityColumns(orderedActivities) {
    if (!orderedActivities || orderedActivities.length === 0) return;
    const baseStartX = snapToGrid(Math.min(START_X, ...orderedActivities.map((a) => a.x)));
    let cursorX = Number.isFinite(baseStartX) ? baseStartX : START_X;

    for (const act of orderedActivities) {
      const { steps, details } = this._getActivityChildren(act.id);
      const span = Math.max(1, steps.length, Number(act.columnSpan) || Math.round(((act.width || COL_W) + STEP_GAP_X) / (COL_W + STEP_GAP_X)) || 1);
      act.columnSpan = span;
      act.width = calcActivityWidth(span);
      act.x = snapToGrid(cursorX);

      steps.forEach((step, idx) => {
        const nextStepX = snapToGrid(cursorX + idx * (COL_W + STEP_GAP_X));
        const stepDx = nextStepX - step.x;
        step.x = nextStepX;
        step.width = COL_W;
        for (const det of details) {
          if (det.parentId === step.id) {
            det.x = snapToGrid(det.x + stepDx);
          }
        }
      });

      cursorX = snapToGrid(cursorX + act.width + ACT_GAP_X);
    }
  }

  resizeActivity(activityId, { columnSpan, delta } = {}) {
    const act = this._findCard(activityId);
    if (!act || act.level !== 'activity') {
      throw new Error(`Activity "${activityId}" not found.`);
    }
    const minSpan = this._getActivityMinSpan(act.id);
    const currentSpan = this._getActivitySpan(act);
    const requestedSpan = columnSpan !== undefined && columnSpan !== null
      ? Math.round(Number(columnSpan))
      : currentSpan + Math.round(Number(delta || 0));

    if (!Number.isFinite(requestedSpan) || requestedSpan < minSpan) {
      throw new Error(`Cannot shrink Activity "${act.text}" below ${minSpan} step column(s) because it currently contains ${minSpan === 1 ? 'at least 1 column' : `${minSpan} parallel steps`}.`);
    }

    this._commitMutation(`Resize activity ${act.id}`, () => {
      this._applyActivitySpan(act, requestedSpan);
    });

    return {
      id: act.id,
      text: act.text,
      columnSpan: act.columnSpan,
      minSpan,
      width: act.width
    };
  }

  moveActivityColumn(activityId, { direction, targetIndex } = {}) {
    const ordered = this._getOrderedActivities();
    const fromIdx = ordered.findIndex((a) => a.id === activityId);
    if (fromIdx < 0) {
      throw new Error(`Activity "${activityId}" not found.`);
    }

    let toIdx = fromIdx;
    if (direction === 'left') {
      toIdx = fromIdx - 1;
    } else if (direction === 'right') {
      toIdx = fromIdx + 1;
    } else if (targetIndex !== undefined && targetIndex !== null) {
      toIdx = Math.max(0, Math.min(ordered.length - 1, Math.round(Number(targetIndex))));
    }

    if (toIdx < 0 || toIdx >= ordered.length || toIdx === fromIdx) {
      return {
        moved: false,
        order: ordered.map((a, idx) => ({ index: idx, id: a.id, text: a.text }))
      };
    }

    this._commitMutation(`Swap activity column ${activityId}`, () => {
      const nextOrdered = this._getOrderedActivities();
      const [ movedAct ] = nextOrdered.splice(fromIdx, 1);
      nextOrdered.splice(toIdx, 0, movedAct);
      this._reflowActivityColumns(nextOrdered);
    });

    const updatedOrder = this._getOrderedActivities();
    return {
      moved: true,
      fromIndex: fromIdx,
      toIndex: toIdx,
      order: updatedOrder.map((a, idx) => ({ index: idx, id: a.id, text: a.text, x: a.x, width: a.width }))
    };
  }

  _commitMutation(label, mutator) {
    const prev = structuredClone(this._state);
    mutator();
    this._commandStack.push(prev, this._state, label);
    this.render();
    this._updateContextPad();
  }

  // Public State / Modeling API
  getState() {
    return structuredClone(this._state);
  }

  setState(nextState, { recordHistory = true, label = 'External update' } = {}) {
    const prev = structuredClone(this._state);
    this._state = structuredClone(nextState);
    if (recordHistory) {
      this._commandStack.push(prev, this._state, label);
    }
    this._renderLevelBar();
    this.render();
    this._updateContextPad();
  }

  async createDiagram(options = {}) {
    this._state = createEmptyStoryMap(options);
    this._selectedId = null;
    this._commandStack.clear();
    this._renderLevelBar();
    this.render();
    this.zoom('fit-viewport');
    this._emit('commandStack.changed', { action: 'create' });
    return { warnings: [] };
  }

  async importJSON(jsonOrObj) {
    const parsed = typeof jsonOrObj === 'string' ? JSON.parse(jsonOrObj) : structuredClone(jsonOrObj);
    if (!parsed || parsed.schema !== 'user-story-map/1.0' || !Array.isArray(parsed.cards)) {
      throw new Error('Invalid User Story Map JSON: expected schema "user-story-map/1.0" with cards array.');
    }
    this._state = {
      schema: 'user-story-map/1.0',
      metadata: {
        title: parsed.metadata?.title || 'User Story Map',
        goal: parsed.metadata?.goal || '',
        scope: parsed.metadata?.scope || '',
        outcomes: parsed.metadata?.outcomes || ''
      },
      levelColors: {
        ...DEFAULT_LEVEL_COLORS,
        ...(parsed.levelColors || {})
      },
      cards: parsed.cards.map((c) => ({ ...c })),
      releases: Array.isArray(parsed.releases) ? parsed.releases.map((r) => ({ ...r })) : [],
      frames: Array.isArray(parsed.frames) ? parsed.frames.map((f) => ({ ...f })) : [],
      labels: Array.isArray(parsed.labels) ? parsed.labels.map((l) => ({ ...l })) : [],
      connectors: Array.isArray(parsed.connectors) ? parsed.connectors.map((c) => ({ ...c })) : []
    };
    this._selectedId = null;
    this._commandStack.clear();
    this._renderLevelBar();
    this.render();
    this.zoom('fit-viewport');
    this._emit('commandStack.changed', { action: 'import' });
    return { warnings: [] };
  }

  async saveJSON({ format = true } = {}) {
    const json = JSON.stringify(this._state, null, format ? 2 : 0);
    return { json };
  }

  async saveSVG() {
    const clone = this._svg.cloneNode(true);
    const vp = clone.querySelector('.usm-viewport');

    // Compute bounding box of all content so exported SVG frames the entire story map cleanly
    const bounds = this._computeContentBounds();
    const pad = 40;
    const vx = bounds.minX - pad;
    const vy = bounds.minY - pad;
    const vw = Math.max(400, bounds.maxX - bounds.minX + pad * 2);
    const vh = Math.max(300, bounds.maxY - bounds.minY + pad * 2);

    if (vp) {
      vp.setAttribute('transform', 'translate(0,0) scale(1)');
    }
    clone.setAttribute('xmlns', SVG_NS);
    clone.setAttribute('viewBox', `${vx} ${vy} ${vw} ${vh}`);
    clone.setAttribute('width', String(Math.round(vw)));
    clone.setAttribute('height', String(Math.round(vh)));
    clone.style.background = '#ffffff';

    const bgRect = document.createElementNS(SVG_NS, 'rect');
    bgRect.setAttribute('x', String(vx));
    bgRect.setAttribute('y', String(vy));
    bgRect.setAttribute('width', String(vw));
    bgRect.setAttribute('height', String(vh));
    bgRect.setAttribute('fill', '#ffffff');
    clone.insertBefore(bgRect, clone.firstChild);

    const serializer = new XMLSerializer();
    return { svg: serializer.serializeToString(clone) };
  }

  setLevelColor(level, colorId) {
    if (![ 'activity', 'step', 'detail' ].includes(level)) {
      throw new Error(`Invalid level "${level}". Expected activity, step, or detail.`);
    }
    if (!LEVEL_COLORS.some((c) => c.id === colorId)) {
      throw new Error(`Invalid colorId "${colorId}".`);
    }
    if (this._state.levelColors[level] === colorId) {
      return;
    }
    const conflictingLevel = [ 'activity', 'step', 'detail' ].find(
      (other) => other !== level && (this._state.levelColors[other] || DEFAULT_LEVEL_COLORS[other]) === colorId
    );
    if (conflictingLevel) {
      throw new Error(`Color "${colorId}" is already selected for level "${conflictingLevel}" and is blocked for "${level}".`);
    }
    this._commitMutation(`Set ${level} color`, () => {
      this._state.levelColors[level] = colorId;
    });
    this._renderLevelBar();
  }

  addCard({ level = 'detail', text = 'New Card', parentId = null, x = null, y = null, storyPoints = null, risky = false, votes = 0 }) {
    if (![ 'activity', 'step', 'detail' ].includes(level)) {
      throw new Error(`Invalid level "${level}"`);
    }

    const existingSameLevel = this._state.cards.filter((c) => c.level === level);
    const parent = parentId ? this._findCard(parentId) : null;

    let calcX = x;
    let calcY = y;

    if (calcX === null || calcX === undefined) {
      if (level === 'activity') {
        const maxX = existingSameLevel.reduce((m, c) => Math.max(m, c.x + c.width), 60);
        calcX = maxX + 30;
      } else if (parent) {
        const siblings = this._state.cards.filter((c) => c.level === level && c.parentId === parent.id);
        if (level === 'step') {
          calcX = siblings.length === 0 ? parent.x : siblings.reduce((m, c) => Math.max(m, c.x + c.width), parent.x) + 20;
        } else {
          calcX = parent.x;
        }
      } else {
        calcX = 100 + existingSameLevel.length * 190;
      }
    }

    if (calcY === null || calcY === undefined) {
      if (level === 'activity') calcY = 125;
      else if (level === 'step') calcY = 245;
      else {
        const siblings = parent
          ? this._state.cards.filter((c) => c.level === 'detail' && c.parentId === parent.id)
          : [];
        calcY = siblings.length === 0 ? 380 : siblings.reduce((m, c) => Math.max(m, c.y + c.height), 380) + 20;
      }
    }

    const card = {
      id: uid(level.slice(0, 3)),
      level,
      text,
      x: snapToGrid(calcX),
      y: snapToGrid(calcY),
      width: COL_W,
      height: CARD_H,
      ...(level === 'activity' ? { columnSpan: 1 } : {}),
      parentId: parent ? parent.id : parentId,
      storyPoints: storyPoints ?? null,
      risky: Boolean(risky),
      votes: Number(votes || 0)
    };

    this._commitMutation(`Add ${level}`, () => {
      this._state.cards.push(card);
      if (level === 'step' && parent && parent.level === 'activity') {
        const minSpan = this._getActivityMinSpan(parent.id);
        const curSpan = this._getActivitySpan(parent);
        if (minSpan > curSpan) {
          this._applyActivitySpan(parent, minSpan);
        }
      }
    });
    this._select(card.id);
    return structuredClone(card);
  }

  updateCard(id, patch = {}) {
    const card = this._findCard(id);
    if (!card) throw new Error(`Card "${id}" not found`);
    this._commitMutation(`Update card ${id}`, () => {
      if (patch.text !== undefined) card.text = String(patch.text);
      if (patch.storyPoints !== undefined) card.storyPoints = patch.storyPoints;
      if (patch.risky !== undefined) card.risky = Boolean(patch.risky);
      if (patch.votes !== undefined) card.votes = Number(patch.votes);
      if (patch.parentId !== undefined) card.parentId = patch.parentId;
      if (patch.x !== undefined) card.x = snapToGrid(patch.x);
      if (patch.y !== undefined) card.y = snapToGrid(patch.y);
    });
    return structuredClone(card);
  }

  moveCard(id, x, y, parentId) {
    return this.updateCard(id, {
      x,
      y,
      ...(parentId !== undefined ? { parentId } : {})
    });
  }

  deleteElement(id) {
    this._commitMutation(`Delete ${id}`, () => {
      this._state.cards = this._state.cards.filter((c) => c.id !== id);
      this._state.releases = this._state.releases.filter((r) => r.id !== id);
      this._state.frames = this._state.frames.filter((f) => f.id !== id);
      this._state.labels = this._state.labels.filter((l) => l.id !== id);
      this._state.connectors = this._state.connectors.filter((cn) => cn.id !== id && cn.fromId !== id && cn.toId !== id);
    });
    if (this._selectedId === id) this._select(null);
  }

  addRelease(label = 'New Release', y = 500, color = '#2563eb') {
    const release = { id: uid('rel'), label, y: snapToGrid(y), color };
    this._commitMutation('Add release slice', () => {
      this._state.releases.push(release);
    });
    return structuredClone(release);
  }

  addFrame({ title = 'Group Frame', x = 80, y = 100, width = 400, height = 260, color = '#e2e8f0' }) {
    const frame = {
      id: uid('frm'),
      title,
      x: snapToGrid(x),
      y: snapToGrid(y),
      width: Math.max(180, snapToGrid(width)),
      height: Math.max(120, snapToGrid(height)),
      color
    };
    this._commitMutation('Add frame', () => {
      this._state.frames.push(frame);
    });
    return structuredClone(frame);
  }

  addLabel({ text = 'Note', x = 100, y = 80, fontSize = 15 }) {
    const lbl = { id: uid('lbl'), text, x: snapToGrid(x), y: snapToGrid(y), fontSize };
    this._commitMutation('Add label', () => {
      this._state.labels.push(lbl);
    });
    return structuredClone(lbl);
  }

  getGridSize() {
    return GRID_SIZE;
  }

  snapAllToGrid() {
    this._commitMutation('Snap all elements to grid', () => {
      for (const c of this._state.cards) {
        c.x = snapToGrid(c.x);
        c.y = snapToGrid(c.y);
        c.width = Math.max(120, snapToGrid(c.width || 180));
        c.height = Math.max(60, snapToGrid(c.height || 80));
      }
      for (const f of this._state.frames) {
        f.x = snapToGrid(f.x);
        f.y = snapToGrid(f.y);
        f.width = Math.max(180, snapToGrid(f.width || 400));
        f.height = Math.max(120, snapToGrid(f.height || 260));
      }
      for (const l of this._state.labels) {
        l.x = snapToGrid(l.x);
        l.y = snapToGrid(l.y);
      }
      for (const r of this._state.releases) {
        r.y = snapToGrid(r.y);
      }
    });
    return { gridSize: GRID_SIZE, snappedCount: this._state.cards.length + this._state.frames.length + this._state.labels.length + this._state.releases.length };
  }

  addConnector(fromId, toId, label = '') {
    if (!this._findCard(fromId) || !this._findCard(toId)) {
      throw new Error('Both source and target cards must exist');
    }
    const conn = { id: uid('conn'), fromId, toId, label };
    this._commitMutation('Add connector', () => {
      this._state.connectors.push(conn);
    });
    return structuredClone(conn);
  }

  autoLayout() {
    this._commitMutation('Auto-layout story map', () => {
      const START_X = 100;
      const COL_W = 180;
      const CARD_H = 80;
      const STEP_GAP_X = 20;
      const ACT_GAP_X = 40;
      const ACT_Y = 140;
      const STEP_Y = 260;
      const DETAIL_START_Y = 380;
      const DETAIL_STEP_Y = 100;
      const RELEASE_TOP_PAD = 40;
      const RELEASE_BOTTOM_PAD = 40;

      const activities = this._state.cards
        .filter((c) => c.level === 'activity')
        .sort((a, b) => (a.x - b.x) || (a.y - b.y));
      const steps = this._state.cards
        .filter((c) => c.level === 'step')
        .sort((a, b) => (a.x - b.x) || (a.y - b.y));
      const details = this._state.cards
        .filter((c) => c.level === 'detail')
        .sort((a, b) => (a.y - b.y) || (a.x - b.x));

      const sortedReleases = [ ...this._state.releases ].sort((a, b) => a.y - b.y);
      const origContentMinY = this._state.cards.reduce((m, c) => Math.min(m, c.y), Infinity);

      // Capture frame card containment before moving cards
      const frameMembers = new Map();
      for (const f of this._state.frames) {
        const members = this._state.cards.filter((c) => {
          const cx = c.x + (c.width || COL_W) / 2;
          const cy = c.y + (c.height || CARD_H) / 2;
          return cx >= f.x && cx <= f.x + f.width && cy >= f.y && cy <= f.y + f.height;
        });
        frameMembers.set(f.id, members.map((c) => c.id));
      }

      // Preserve each detail card's release band relative to release divider lines
      const detailBandById = new Map();
      for (const det of details) {
        const centerY = det.y + (det.height || CARD_H) / 2;
        let band = sortedReleases.length;
        for (let i = 0; i < sortedReleases.length; i++) {
          if (centerY < sortedReleases[i].y) {
            band = i;
            break;
          }
        }
        detailBandById.set(det.id, band);
      }

      // 1. Lay out Activities (L1) and Steps (L2) on the 20px grid
      let cursorX = START_X;
      const placedStepIds = new Set();

      for (const act of activities) {
        const actSteps = steps.filter((s) => s.parentId === act.id);
        const span = Math.max(1, actSteps.length, Number(act.columnSpan) || 1);
        act.columnSpan = span;
        act.x = snapToGrid(cursorX);
        act.y = ACT_Y;
        act.width = calcActivityWidth(span);
        act.height = CARD_H;

        actSteps.forEach((step, idx) => {
          step.x = snapToGrid(cursorX + idx * (COL_W + STEP_GAP_X));
          step.y = STEP_Y;
          step.width = COL_W;
          step.height = CARD_H;
          placedStepIds.add(step.id);
        });

        cursorX = snapToGrid(cursorX + act.width + ACT_GAP_X);
      }

      // Place orphan steps (no matching parent activity) to the right
      const orphanSteps = steps.filter((s) => !placedStepIds.has(s.id));
      for (const step of orphanSteps) {
        step.x = snapToGrid(cursorX);
        step.y = STEP_Y;
        step.width = COL_W;
        step.height = CARD_H;
        placedStepIds.add(step.id);
        cursorX = snapToGrid(cursorX + COL_W + STEP_GAP_X);
      }

      // 2. Lay out Details (L3) per release band and reposition Release slice lines cleanly
      const stepById = new Map(steps.map((s) => [ s.id, s ]));
      const columnKeys = steps.map((s) => s.id);
      const orphanDetails = details.filter((d) => !stepById.has(d.parentId));
      const ORPHAN_COL_KEY = '__orphan__';
      const orphanColX = snapToGrid(cursorX);
      if (orphanDetails.length > 0) {
        columnKeys.push(ORPHAN_COL_KEY);
      }

      const numBands = sortedReleases.length + 1;
      let bandTopY = DETAIL_START_Y;

      for (let band = 0; band < numBands; band++) {
        let maxRowsInBand = 0;

        for (const colKey of columnKeys) {
          const colX = colKey === ORPHAN_COL_KEY ? orphanColX : stepById.get(colKey).x;
          const colDetails = details.filter((d) => {
            const belongsToCol = colKey === ORPHAN_COL_KEY
              ? !stepById.has(d.parentId)
              : d.parentId === colKey;
            return belongsToCol && detailBandById.get(d.id) === band;
          });

          colDetails.forEach((det, rowIdx) => {
            det.x = snapToGrid(colX);
            det.y = snapToGrid(bandTopY + rowIdx * DETAIL_STEP_Y);
            det.width = COL_W;
            det.height = CARD_H;
          });

          if (colDetails.length > maxRowsInBand) {
            maxRowsInBand = colDetails.length;
          }
        }

        if (band < sortedReleases.length) {
          const bandBottomY = maxRowsInBand > 0
            ? bandTopY + (maxRowsInBand - 1) * DETAIL_STEP_Y + CARD_H
            : bandTopY + CARD_H;
          sortedReleases[band].y = snapToGrid(bandBottomY + RELEASE_TOP_PAD);
          bandTopY = snapToGrid(sortedReleases[band].y + RELEASE_BOTTOM_PAD);
        }
      }

      // 3. Resize and reposition Frames to wrap their contained cards on the 20px grid
      const cardById = new Map(this._state.cards.map((c) => [ c.id, c ]));
      for (const f of this._state.frames) {
        const memberIds = frameMembers.get(f.id) || [];
        const memberCards = memberIds.map((id) => cardById.get(id)).filter(Boolean);
        if (memberCards.length > 0) {
          let minX = Infinity;
          let minY = Infinity;
          let maxX = -Infinity;
          let maxY = -Infinity;
          for (const c of memberCards) {
            minX = Math.min(minX, c.x);
            minY = Math.min(minY, c.y);
            maxX = Math.max(maxX, c.x + c.width);
            maxY = Math.max(maxY, c.y + c.height);
          }
          f.x = snapToGrid(minX - 20);
          f.y = snapToGrid(minY - 40);
          f.width = Math.max(180, snapToGrid((maxX - minX) + 40));
          f.height = Math.max(120, snapToGrid((maxY - minY) + 60));
        } else {
          f.x = snapToGrid(f.x);
          f.y = snapToGrid(f.y);
          f.width = Math.max(180, snapToGrid(f.width || 400));
          f.height = Math.max(120, snapToGrid(f.height || 260));
        }
      }

      // 4. Align and grid-snap Labels so header labels sit cleanly above frames and cards
      let topMostY = ACT_Y;
      let leftMostX = START_X;
      for (const c of this._state.cards) {
        topMostY = Math.min(topMostY, c.y);
        leftMostX = Math.min(leftMostX, c.x);
      }
      for (const f of this._state.frames) {
        topMostY = Math.min(topMostY, f.y);
        leftMostX = Math.min(leftMostX, f.x);
      }

      const headerThreshold = Number.isFinite(origContentMinY) ? origContentMinY : ACT_Y;
      const headerLabels = this._state.labels
        .filter((l) => l.y < headerThreshold)
        .sort((a, b) => (a.y - b.y) || (a.x - b.x));
      const bodyLabels = this._state.labels.filter((l) => l.y >= headerThreshold);

      headerLabels.forEach((lbl, idx) => {
        const offsetFromBottom = (headerLabels.length - 1 - idx) * 40;
        lbl.x = snapToGrid(leftMostX);
        lbl.y = snapToGrid(topMostY - 40 - offsetFromBottom);
      });

      for (const lbl of bodyLabels) {
        lbl.x = snapToGrid(lbl.x);
        lbl.y = snapToGrid(lbl.y);
        for (const rel of sortedReleases) {
          if (Math.abs(lbl.y - rel.y) < GRID_SIZE) {
            lbl.y = snapToGrid(rel.y - GRID_SIZE);
          }
        }
      }
    });
    this.zoom('fit-viewport');
  }

  undo() {
    const ok = this._commandStack.undo((s) => {
      this._state = s;
      this._renderLevelBar();
      this.render();
      this._updateContextPad();
    });
    return ok;
  }

  redo() {
    const ok = this._commandStack.redo((s) => {
      this._state = s;
      this._renderLevelBar();
      this.render();
      this._updateContextPad();
    });
    return ok;
  }

  zoom(arg) {
    if (arg === 'fit-viewport') {
      const rect = this._svg.getBoundingClientRect();
      const w = rect.width || 1000;
      const h = rect.height || 700;
      const bounds = this._computeContentBounds();
      const bw = Math.max(200, bounds.maxX - bounds.minX + 120);
      const bh = Math.max(200, bounds.maxY - bounds.minY + 120);
      const scale = Math.min(1.15, Math.max(0.35, Math.min((w - 100) / bw, (h - 100) / bh)));
      this._viewport.scale = scale;
      this._viewport.x = (w - bw * scale) / 2 - (bounds.minX - 60) * scale;
      this._viewport.y = Math.max(60, (h - bh * scale) / 2 - (bounds.minY - 60) * scale);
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

    for (const c of this._state.cards) {
      minX = Math.min(minX, c.x);
      minY = Math.min(minY, c.y);
      maxX = Math.max(maxX, c.x + c.width);
      maxY = Math.max(maxY, c.y + c.height);
    }
    for (const f of this._state.frames) {
      minX = Math.min(minX, f.x);
      minY = Math.min(minY, f.y);
      maxX = Math.max(maxX, f.x + f.width);
      maxY = Math.max(maxY, f.y + f.height);
    }
    for (const r of this._state.releases) {
      minY = Math.min(minY, r.y - 20);
      maxY = Math.max(maxY, r.y + 30);
    }
    for (const l of this._state.labels) {
      const fontSize = l.fontSize || 15;
      const approxW = Math.max(120, String(l.text || '').length * (fontSize * 0.55));
      minX = Math.min(minX, l.x);
      minY = Math.min(minY, l.y - fontSize);
      maxX = Math.max(maxX, l.x + approxW);
      maxY = Math.max(maxY, l.y + 10);
    }
    if (!Number.isFinite(minX)) {
      return { minX: 50, minY: 50, maxX: 900, maxY: 600 };
    }
    return { minX, minY, maxX, maxY };
  }

  _applyViewport() {
    const vp = this._svg.querySelector('.usm-viewport');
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

  render() {
    this._svg.innerHTML = '';

    // Defs: arrowhead + drop shadow
    const defs = document.createElementNS(SVG_NS, 'defs');
    defs.innerHTML = `
      <marker id="usm-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto" markerUnits="strokeWidth">
        <path d="M0,0 L0,6 L9,3 z" fill="#475569" />
      </marker>
      <filter id="usm-shadow" x="-10%" y="-10%" width="120%" height="130%">
        <feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#0f172a" flood-opacity="0.12" />
      </filter>
    `;
    this._svg.appendChild(defs);

    const vp = document.createElementNS(SVG_NS, 'g');
    vp.setAttribute('class', 'usm-viewport');
    vp.setAttribute('transform', `translate(${this._viewport.x}, ${this._viewport.y}) scale(${this._viewport.scale})`);
    this._svg.appendChild(vp);

    // 1. Frames (background containers)
    for (const frame of this._state.frames) {
      const g = document.createElementNS(SVG_NS, 'g');
      g.setAttribute('data-id', frame.id);
      g.style.cursor = 'move';
      const selected = this._selectedId === frame.id;

      g.innerHTML = `
        <rect x="${frame.x}" y="${frame.y}" width="${frame.width}" height="${frame.height}" rx="10"
          fill="${frame.color || '#f1f5f9'}" fill-opacity="0.35"
          stroke="${selected ? '#2563eb' : '#94a3b8'}" stroke-width="${selected ? 2 : 1.5}" stroke-dasharray="6,4" />
        <text x="${frame.x + 12}" y="${frame.y + 22}" font-size="13" font-weight="600" fill="#334155" font-family="sans-serif">${escapeXml(frame.title)}</text>
        <rect data-resize-frame="${frame.id}" x="${frame.x + frame.width - 12}" y="${frame.y + frame.height - 12}" width="12" height="12" rx="2" fill="#64748b" style="cursor:nwse-resize" />
      `;
      vp.appendChild(g);
    }

    // 1b. Activity Column Lanes (visual left & right alignment separators for Activity -> Steps -> Stories)
    const bounds = this._computeContentBounds();
    const actColorSpec = getColorSpec(this._state.levelColors.activity || DEFAULT_LEVEL_COLORS.activity);
    const orderedActivities = this._getOrderedActivities();
    for (const act of orderedActivities) {
      const laneTop = act.y - 14;
      const laneBottom = Math.max(bounds.maxY + 36, act.y + 440);
      const laneLeft = act.x - 10;
      const laneRight = act.x + act.width + 10;
      const laneG = document.createElementNS(SVG_NS, 'g');
      laneG.setAttribute('class', 'usm-activity-lane');
      laneG.setAttribute('data-lane-activity', act.id);
      laneG.innerHTML = `
        <rect x="${laneLeft}" y="${laneTop}" width="${laneRight - laneLeft}" height="${laneBottom - laneTop}" rx="8"
          fill="${actColorSpec.fill}" fill-opacity="0.11" pointer-events="none" />
        <line x1="${laneLeft}" y1="${laneTop}" x2="${laneLeft}" y2="${laneBottom}"
          stroke="${actColorSpec.border}" stroke-opacity="0.55" stroke-width="1.5" stroke-dasharray="6,5" pointer-events="none" />
        <line x1="${laneRight}" y1="${laneTop}" x2="${laneRight}" y2="${laneBottom}"
          stroke="${actColorSpec.border}" stroke-opacity="0.55" stroke-width="1.5" stroke-dasharray="6,5" pointer-events="none" />
      `;
      vp.appendChild(laneG);
    }

    // 2. Release Slice Lines (horizontal dividers)
    const lineLeft = Math.min(40, bounds.minX - 40);
    const lineRight = Math.max(1150, bounds.maxX + 80);

    for (const rel of this._state.releases) {
      const g = document.createElementNS(SVG_NS, 'g');
      g.setAttribute('data-id', rel.id);
      g.style.cursor = 'ns-resize';
      const selected = this._selectedId === rel.id;
      const color = rel.color || '#2563eb';

      g.innerHTML = `
        <line x1="${lineLeft}" y1="${rel.y}" x2="${lineRight}" y2="${rel.y}"
          stroke="${selected ? '#1d4ed8' : color}" stroke-width="${selected ? 3 : 2}" stroke-dasharray="8,6" />
        <rect x="${lineLeft}" y="${rel.y - 14}" width="${Math.max(170, rel.label.length * 7.5 + 24)}" height="26" rx="13"
          fill="${color}" />
        <text x="${lineLeft + 12}" y="${rel.y + 4}" font-size="12" font-weight="600" fill="#ffffff" font-family="sans-serif">${escapeXml(rel.label)}</text>
      `;
      vp.appendChild(g);
    }

    // 3. Connectors between cards
    for (const conn of this._state.connectors) {
      const from = this._findCard(conn.fromId);
      const to = this._findCard(conn.toId);
      if (!from || !to) continue;
      const x1 = from.x + from.width / 2;
      const y1 = from.y + from.height;
      const x2 = to.x + to.width / 2;
      const y2 = to.y;
      const midY = (y1 + y2) / 2;

      const g = document.createElementNS(SVG_NS, 'g');
      g.setAttribute('data-id', conn.id);
      g.innerHTML = `
        <path d="M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}"
          fill="none" stroke="#475569" stroke-width="2" marker-end="url(#usm-arrow)" />
        ${conn.label ? `<text x="${(x1 + x2) / 2}" y="${midY - 6}" text-anchor="middle" font-size="11" fill="#475569" font-family="sans-serif">${escapeXml(conn.label)}</text>` : ''}
      `;
      vp.appendChild(g);
    }

    // 4. Text Labels
    for (const lbl of this._state.labels) {
      const g = document.createElementNS(SVG_NS, 'g');
      g.setAttribute('data-id', lbl.id);
      g.style.cursor = 'move';
      const selected = this._selectedId === lbl.id;
      g.innerHTML = `
        <text x="${lbl.x}" y="${lbl.y}" font-size="${lbl.fontSize || 15}" font-weight="700"
          fill="${selected ? '#2563eb' : '#1e293b'}" font-family="sans-serif">${escapeXml(lbl.text)}</text>
      `;
      vp.appendChild(g);
    }

    // 5. Sticky Note Cards (colored strictly by their fixed horizontal level color)
    for (const card of this._state.cards) {
      const levelColorId = this._state.levelColors[card.level] || DEFAULT_LEVEL_COLORS[card.level];
      const spec = getColorSpec(levelColorId);
      const selected = this._selectedId === card.id;
      const lines = wrapTextLines(card.text, Math.max(16, Math.floor(card.width / 9)));

      const g = document.createElementNS(SVG_NS, 'g');
      g.setAttribute('data-id', card.id);
      g.setAttribute('data-level', card.level);
      g.style.cursor = 'move';

      const levelLabel = card.level === 'activity' ? 'ACTIVITY' : card.level === 'step' ? 'STEP' : 'STORY';

      let badgesHtml = '';
      if (card.storyPoints !== null && card.storyPoints !== undefined) {
        badgesHtml += `
          <rect x="${card.x + card.width - 34}" y="${card.y + card.height - 22}" width="26" height="16" rx="4" fill="#ffffff" fill-opacity="0.85" stroke="${spec.border}" stroke-width="1" />
          <text x="${card.x + card.width - 21}" y="${card.y + card.height - 10}" text-anchor="middle" font-size="10" font-weight="700" fill="${spec.text}" font-family="sans-serif">${card.storyPoints}</text>
        `;
      }
      if (card.risky) {
        badgesHtml += `
          <rect x="${card.x + 8}" y="${card.y + card.height - 22}" width="48" height="16" rx="4" fill="#fee2e2" stroke="#dc2626" stroke-width="1" />
          <text x="${card.x + 32}" y="${card.y + card.height - 10}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#991b1b" font-family="sans-serif">⚠ RISKY</text>
        `;
      }
      if (card.votes > 0) {
        const vx = card.risky ? card.x + 62 : card.x + 8;
        badgesHtml += `
          <rect x="${vx}" y="${card.y + card.height - 22}" width="32" height="16" rx="4" fill="#ffffff" fill-opacity="0.85" />
          <text x="${vx + 16}" y="${card.y + card.height - 10}" text-anchor="middle" font-size="10" font-weight="600" fill="#334155" font-family="sans-serif">👍${card.votes}</text>
        `;
      }

      const textSvg = lines.map((line, i) => `
        <text x="${card.x + 12}" y="${card.y + 34 + i * 16}" font-size="12.5" font-weight="600" fill="${spec.text}" font-family="sans-serif">${escapeXml(line)}</text>
      `).join('');

      const resizeHandleSvg = card.level === 'activity'
        ? `<rect data-resize-activity="${card.id}" x="${card.x + card.width - 8}" y="${card.y + 18}" width="6" height="${Math.max(24, card.height - 36)}" rx="3" fill="${spec.border}" fill-opacity="0.55" style="cursor:ew-resize" />`
        : '';

      g.innerHTML = `
        <rect x="${card.x}" y="${card.y}" width="${card.width}" height="${card.height}" rx="6"
          fill="${spec.fill}" stroke="${selected ? '#2563eb' : spec.border}" stroke-width="${selected ? 2.5 : 1.5}" filter="url(#usm-shadow)" />
        <text x="${card.x + 10}" y="${card.y + 15}" font-size="9" font-weight="700" letter-spacing="0.06em" fill="${spec.border}" font-family="sans-serif">${levelLabel}</text>
        ${textSvg}
        ${badgesHtml}
        ${resizeHandleSvg}
      `;
      vp.appendChild(g);
    }
  }
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
