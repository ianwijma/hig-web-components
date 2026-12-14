/**
 * Undo manager: a labelled undo and redo stack, like NSUndoManager (G18). A menu can show "Undo Typing".
 *
 * ```ts
 * const undo = new UndoManager();
 * undo.push({ label: 'Typing', undo: () => (field.value = before), redo: () => (field.value = after) });
 * undo.undoLabel; // 'Typing'
 * await undo.undo();
 *
 * undo.beginGroup('Move 3 items'); // everything pushed until endGroup is one step
 * undo.push(a);
 * undo.push(b);
 * undo.endGroup();
 * ```
 *
 * Nothing here runs at load (D: Q24).
 */

/** One step that can be undone and redone. */
export interface UndoAction {
  /** What the step did, for a menu: "Typing", "Delete". */
  label: string;
  /** Takes the step back. May be async. */
  undo(): void | Promise<void>;
  /** Does the step again. May be async. */
  redo(): void | Promise<void>;
}

/** Options of `UndoManager`. */
export interface UndoManagerOptions {
  /** How many steps are kept. The oldest is dropped past it. Default 100. */
  limit?: number;
}

/** The undo and redo stacks. See the file comment. */
export class UndoManager {
  readonly #limit: number;
  #undoStack: UndoAction[] = [];
  #redoStack: UndoAction[] = [];
  #group: { label: string; actions: UndoAction[] } | undefined;
  #depth = 0;
  #running = false;
  #deferred: UndoAction[] = [];
  readonly #listeners = new Set<() => void>();

  constructor(options: UndoManagerOptions = {}) {
    const limit = options.limit ?? 100;
    this.#limit = Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : 100;
  }

  /** Whether there is a step to undo. */
  get canUndo(): boolean {
    return this.#undoStack.length > 0;
  }

  /** Whether there is a step to redo. */
  get canRedo(): boolean {
    return this.#redoStack.length > 0;
  }

  /** The label of the step the next `undo` takes back. */
  get undoLabel(): string | undefined {
    return this.#undoStack.at(-1)?.label;
  }

  /** The label of the step the next `redo` does again. */
  get redoLabel(): string | undefined {
    return this.#redoStack.at(-1)?.label;
  }

  /** The labels of all steps that can be undone, newest first. */
  get undoLabels(): readonly string[] {
    return this.#undoStack.map((action) => action.label).reverse();
  }

  /** The labels of all steps that can be redone, next first. */
  get redoLabels(): readonly string[] {
    return this.#redoStack.map((action) => action.label).reverse();
  }

  /**
   * Records a step and clears the redo stack. While a group is open the step joins the group.
   * A push made while an `undo` or `redo` runs (by the action itself or by the app) waits and is recorded when the
   * undo or redo has finished, after the undone step moved to the other stack, so it clears the redo stack like any push.
   */
  push(action: UndoAction): void {
    if (this.#running) {
      this.#deferred.push(action);
      return;
    }
    if (this.#group) {
      this.#group.actions.push(action);
      return;
    }
    this.#record(action);
  }

  /**
   * Starts a group: the steps pushed until the matching `endGroup` are one undo step with this label.
   * A group inside a group folds into the outer one.
   */
  beginGroup(label: string): void {
    if (this.#running) return;
    if (this.#depth++ === 0) this.#group = { label, actions: [] };
  }

  /** Ends the group. An empty group is dropped. Without an open group it does nothing. */
  endGroup(): void {
    if (this.#depth === 0) return;
    if (--this.#depth > 0) return;
    const group = this.#group!;
    this.#group = undefined;
    if (group.actions.length === 0) return;
    const actions = group.actions;
    this.#record({
      label: group.label,
      undo: async () => {
        for (const action of [...actions].reverse()) await action.undo();
      },
      redo: async () => {
        for (const action of actions) await action.redo();
      },
    });
  }

  /**
   * Takes the last step back and moves it to the redo stack.
   *
   * @returns `false` when there was nothing to undo, or an undo or redo is already running.
   */
  async undo(): Promise<boolean> {
    return this.#run(this.#undoStack, this.#redoStack, 'undo');
  }

  /**
   * Does the last undone step again and moves it back to the undo stack.
   *
   * @returns `false` when there was nothing to redo, or an undo or redo is already running.
   */
  async redo(): Promise<boolean> {
    return this.#run(this.#redoStack, this.#undoStack, 'redo');
  }

  /** Forgets every step. An open group is closed and dropped. */
  clear(): void {
    this.#undoStack = [];
    this.#redoStack = [];
    this.#group = undefined;
    this.#depth = 0;
    this.#notify();
  }

  /**
   * Calls the listener after every change of the stacks, so a menu can update its labels.
   *
   * @returns A function that removes the listener.
   */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  #record(action: UndoAction): void {
    this.#undoStack.push(action);
    if (this.#undoStack.length > this.#limit) this.#undoStack.splice(0, this.#undoStack.length - this.#limit);
    this.#redoStack = [];
    this.#notify();
  }

  async #run(from: UndoAction[], to: UndoAction[], kind: 'undo' | 'redo'): Promise<boolean> {
    if (this.#running || from.length === 0) return false;
    const action = from.pop()!;
    this.#running = true;
    try {
      try {
        await action[kind]();
      } catch (error) {
        // The step failed: it stays where it was, so the stacks still match the document.
        from.push(action);
        throw error;
      }
      // `clear` may have run meanwhile: then the stacks are new and the step is gone.
      if (from === this.#undoStack || from === this.#redoStack) {
        to.push(action);
        if (to === this.#undoStack && to.length > this.#limit) to.splice(0, to.length - this.#limit);
      }
    } finally {
      this.#running = false;
      // Pushes that came during the run are recorded now, in order. Each one clears the redo stack.
      for (const deferred of this.#deferred.splice(0)) this.push(deferred);
      this.#notify();
    }
    return true;
  }

  #notify(): void {
    for (const listener of [...this.#listeners]) listener();
  }
}
