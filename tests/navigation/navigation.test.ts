// Pure tests of UndoManager, SelectionModel and RestoreRegistry (G18). No DOM needed.
import { describe, expect, test } from 'bun:test';
import { RestoreRegistry } from '../../packages/core/src/navigation/restore-state';
import { SelectionModel } from '../../packages/core/src/navigation/selection';
import { UndoManager, type UndoAction } from '../../packages/core/src/navigation/undo-manager';

/** An action that appends to a log when it is undone or redone. */
function action(label: string, log: string[]): UndoAction {
  return { label, undo: () => void log.push(`undo ${label}`), redo: () => void log.push(`redo ${label}`) };
}

describe('UndoManager', () => {
  test('labels follow the stacks', async () => {
    const log: string[] = [];
    const undo = new UndoManager();
    expect(undo.canUndo).toBe(false);
    expect(undo.undoLabel).toBeUndefined();
    for (const label of ['Typing', 'Delete', 'Paste']) undo.push(action(label, log));
    expect(undo.canUndo).toBe(true);
    expect(undo.undoLabel).toBe('Paste');
    expect(undo.undoLabels).toEqual(['Paste', 'Delete', 'Typing']);
    expect(undo.redoLabel).toBeUndefined();

    expect(await undo.undo()).toBe(true);
    expect(undo.undoLabel).toBe('Delete');
    expect(undo.redoLabel).toBe('Paste');
    expect(await undo.undo()).toBe(true);
    expect(undo.redoLabels).toEqual(['Delete', 'Paste']);
    expect(await undo.redo()).toBe(true);
    expect(undo.redoLabels).toEqual(['Paste']);
    expect(undo.undoLabels).toEqual(['Delete', 'Typing']);
    expect(log).toEqual(['undo Paste', 'undo Delete', 'redo Delete']);
  });

  test('undo and redo return false when there is nothing to do', async () => {
    const undo = new UndoManager();
    expect(await undo.undo()).toBe(false);
    expect(await undo.redo()).toBe(false);
  });

  test('a push clears the redo stack', async () => {
    const log: string[] = [];
    const undo = new UndoManager();
    undo.push(action('A', log));
    await undo.undo();
    expect(undo.canRedo).toBe(true);
    undo.push(action('B', log));
    expect(undo.canRedo).toBe(false);
    expect(undo.undoLabels).toEqual(['B']);
  });

  test('a group is one step: undone in reverse, redone in order, nested groups fold in', async () => {
    const log: string[] = [];
    const undo = new UndoManager();
    undo.beginGroup('Move');
    undo.push(action('a', log));
    undo.beginGroup('inner');
    undo.push(action('b', log));
    undo.endGroup();
    undo.push(action('c', log));
    expect(undo.canUndo).toBe(false); // still open
    undo.endGroup();
    expect(undo.undoLabels).toEqual(['Move']);
    await undo.undo();
    expect(log).toEqual(['undo c', 'undo b', 'undo a']);
    log.length = 0;
    await undo.redo();
    expect(log).toEqual(['redo a', 'redo b', 'redo c']);
  });

  test('an empty group is dropped, and an endGroup without a group does nothing', () => {
    const undo = new UndoManager();
    undo.beginGroup('Nothing');
    undo.endGroup();
    undo.endGroup();
    expect(undo.canUndo).toBe(false);
  });

  test('the limit drops the oldest step', () => {
    const undo = new UndoManager({ limit: 2 });
    for (const label of ['1', '2', '3']) undo.push({ label, undo() {}, redo() {} });
    expect(undo.undoLabels).toEqual(['3', '2']);
  });

  test('a push made during an async undo is recorded after it, and clears the redo stack', async () => {
    const undo = new UndoManager();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    undo.push({ label: 'A', undo: () => gate, redo() {} });
    const running = undo.undo();
    undo.push({ label: 'B', undo() {}, redo() {} }); // the app pushes while the undo is still running
    expect(undo.undoLabels).toEqual([]);
    release();
    expect(await running).toBe(true);
    expect(undo.undoLabels).toEqual(['B']);
    expect(undo.redoLabels).toEqual([]); // A was undone, then B was recorded: redo is gone
  });

  test('a push made during a redo is recorded after it', async () => {
    const undo = new UndoManager();
    undo.push({ label: 'A', undo() {}, redo: async () => undo.push({ label: 'B', undo() {}, redo() {} }) });
    await undo.undo();
    await undo.redo();
    expect(undo.undoLabels).toEqual(['B', 'A']);
    expect(undo.redoLabels).toEqual([]);
  });

  test('async actions are awaited', async () => {
    const order: string[] = [];
    const undo = new UndoManager();
    undo.push({
      label: 'Slow',
      undo: async () => {
        await Promise.resolve();
        order.push('undone');
      },
      redo() {},
    });
    await undo.undo();
    expect(order).toEqual(['undone']);
  });

  test('a failing undo keeps the step and rejects', async () => {
    const undo = new UndoManager();
    undo.push({
      label: 'Bad',
      undo() {
        throw new Error('no');
      },
      redo() {},
    });
    await expect(undo.undo()).rejects.toThrow('no');
    expect(undo.undoLabel).toBe('Bad');
  });

  test('subscribe is called after every change and can be removed', async () => {
    const undo = new UndoManager();
    let calls = 0;
    const off = undo.subscribe(() => calls++);
    undo.push({ label: 'A', undo() {}, redo() {} });
    await undo.undo();
    await undo.redo();
    undo.clear();
    expect(calls).toBe(4);
    off();
    undo.push({ label: 'B', undo() {}, redo() {} });
    expect(calls).toBe(4);
    expect(undo.undoLabels).toEqual(['B']);
  });
});

describe('SelectionModel', () => {
  test('single mode replaces the selection', () => {
    const selection = new SelectionModel<string>();
    expect(selection.mode).toBe('single');
    expect(selection.select('a')).toBe(true);
    expect(selection.select('a')).toBe(false);
    expect(selection.select('b', { extend: true })).toBe(true);
    expect([...selection.selected]).toEqual(['b']);
    expect(selection.anchor).toBe('b');
    expect(selection.isSelected('a')).toBe(false);
  });

  test('none mode selects nothing', () => {
    const selection = new SelectionModel({ mode: 'none' });
    expect(selection.select('a')).toBe(false);
    expect(selection.set(['a'])).toBe(false);
    expect(selection.selected.size).toBe(0);
  });

  test('multiple mode: plain select replaces, extend adds, toggle flips one', () => {
    const selection = new SelectionModel({ mode: 'multiple' });
    selection.select('a');
    selection.select('b', { extend: true });
    expect([...selection.selected]).toEqual(['a', 'b']);
    expect(selection.anchor).toBe('a');
    selection.select('c');
    expect([...selection.selected]).toEqual(['c']);
    expect(selection.toggle('d')).toBe(true);
    expect([...selection.selected]).toEqual(['c', 'd']);
    expect(selection.toggle('c')).toBe(true);
    expect([...selection.selected]).toEqual(['d']);
    expect(selection.deselect('x')).toBe(false);
    expect(selection.deselect('d')).toBe(true);
  });

  test('selectRange runs from the anchor in the order of the keys, in both directions', () => {
    const keys = ['a', 'b', 'c', 'd', 'e'];
    const selection = new SelectionModel({ mode: 'multiple' });
    selection.select('b');
    expect(selection.selectRange(keys, 'd')).toBe(true);
    expect([...selection.selected]).toEqual(['b', 'c', 'd']);
    expect(selection.selectRange(keys, 'a')).toBe(true);
    expect([...selection.selected]).toEqual(['a', 'b']);
    expect(selection.anchor).toBe('b');
    expect(new SelectionModel({ mode: 'single' }).selectRange(keys, 'c')).toBe(false);
  });

  test('changing the mode trims the selection', () => {
    const selection = new SelectionModel({ mode: 'multiple', selected: ['a', 'b', 'c'] });
    const seen: number[] = [];
    selection.subscribe((selected) => seen.push(selected.size));
    selection.mode = 'single';
    expect([...selection.selected]).toEqual(['c']);
    selection.mode = 'none';
    expect(selection.selected.size).toBe(0);
    expect(seen).toEqual([1, 0]);
  });

  test('subscribe only fires on a real change', () => {
    const selection = new SelectionModel({ mode: 'multiple' });
    let calls = 0;
    const off = selection.subscribe(() => calls++);
    selection.set(['a', 'b']);
    selection.set(['b', 'a']); // same keys
    selection.clear();
    selection.clear();
    expect(calls).toBe(2);
    off();
    selection.select('x');
    expect(calls).toBe(2);
  });
});

describe('RestoreRegistry', () => {
  test('save collects every hook and restore hands each its state', () => {
    const registry = new RestoreRegistry();
    let scroll = 5;
    let text = 'hi';
    registry.register('scroll', { save: () => scroll, restore: (state: number) => (scroll = state) });
    registry.register('text', { save: () => text, restore: (state: string) => (text = state) });
    expect(registry.size).toBe(2);
    const snapshot = registry.save();
    expect(snapshot).toEqual({ scroll: 5, text: 'hi' });
    expect(structuredClone(snapshot)).toEqual(snapshot);
    scroll = 99;
    text = 'changed';
    registry.restore(snapshot);
    expect([scroll, text]).toEqual([5, 'hi']);
  });

  test('unregister removes the hook, a duplicate key replaces, unknown keys and empty snapshots are ignored', () => {
    const registry = new RestoreRegistry();
    const calls: string[] = [];
    const offFirst = registry.register('k', { save: () => 1, restore: () => calls.push('first') });
    registry.register('k', { save: () => 2, restore: () => calls.push('second') });
    expect(registry.size).toBe(1);
    offFirst(); // the first hook is gone already: this must not remove the second
    expect(registry.size).toBe(1);
    registry.restore({ k: 0, unknown: 1 });
    registry.restore(undefined);
    registry.restore(null);
    expect(calls).toEqual(['second']);
  });

  test('a throwing hook does not stop the others, and the first error is rethrown after the loop', () => {
    const registry = new RestoreRegistry();
    const calls: string[] = [];
    registry.register('a', {
      save: () => 0,
      restore: () => {
        throw new Error('first');
      },
    });
    registry.register('b', {
      save: () => 0,
      restore: () => {
        throw new Error('second');
      },
    });
    registry.register('c', { save: () => 0, restore: () => calls.push('c') });
    expect(() => registry.restore({ a: 1, b: 1, c: 1 })).toThrow('first');
    expect(calls).toEqual(['c']);
  });
});
