/**
 * Lightweight undo/redo command stack for StoryMapModeler.
 * Stores immutable state snapshots so undo/redo is deterministic and
 * easy to integrate with collaboration & version history.
 */
export default class CommandStack {
  constructor(onChange) {
    this._undoStack = [];
    this._redoStack = [];
    this._onChange = onChange || (() => {});
  }

  clear() {
    this._undoStack = [];
    this._redoStack = [];
  }

  push(prevState, nextState, label = 'Edit') {
    this._undoStack.push({
      prev: structuredClone(prevState),
      next: structuredClone(nextState),
      label
    });
    this._redoStack = [];
    this._onChange({ label, action: 'execute' });
  }

  canUndo() {
    return this._undoStack.length > 0;
  }

  canRedo() {
    return this._redoStack.length > 0;
  }

  undo(applyState) {
    if (!this.canUndo()) return false;
    const entry = this._undoStack.pop();
    this._redoStack.push(entry);
    applyState(structuredClone(entry.prev));
    this._onChange({ label: entry.label, action: 'undo' });
    return true;
  }

  redo(applyState) {
    if (!this.canRedo()) return false;
    const entry = this._redoStack.pop();
    this._undoStack.push(entry);
    applyState(structuredClone(entry.next));
    this._onChange({ label: entry.label, action: 'redo' });
    return true;
  }
}
