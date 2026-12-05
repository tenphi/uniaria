import { describe, expect, it } from 'vitest';

import { createUndoStack } from './undo-stack';

describe('createUndoStack', () => {
  it('steps back and forward through recorded states', () => {
    const stack = createUndoStack(['a']);
    stack.record(['a', 'b']);
    stack.record(['a', 'b', 'c']);
    expect(stack.canUndo()).toBe(true);
    expect(stack.canRedo()).toBe(false);
    expect(stack.undo()).toEqual(['a', 'b']);
    expect(stack.undo()).toEqual(['a']);
    expect(stack.undo()).toBeUndefined();
    expect(stack.redo()).toEqual(['a', 'b']);
    expect(stack.canRedo()).toBe(true);
  });

  it('drops the states an edit after undo replaces', () => {
    const stack = createUndoStack(0);
    stack.record(1);
    stack.record(2);
    stack.undo();
    stack.record(5);
    expect(stack.canRedo()).toBe(false);
    expect(stack.undo()).toBe(1);
    expect(stack.redo()).toBe(5);
  });

  it('joins a group’s edits within the delay, and starts again after a pause', () => {
    const stack = createUndoStack('');
    stack.record('h', { group: 'insert', time: 0 });
    stack.record('hi', { group: 'insert', time: 200 });
    stack.record('hi!', { group: 'insert', time: 900 });
    stack.record('hi', { group: 'delete', time: 950 });
    expect(stack.undo()).toBe('hi!');
    expect(stack.undo()).toBe('hi');
    expect(stack.undo()).toBe('');
  });

  it('starts a new entry after seal() or undo()', () => {
    const stack = createUndoStack('');
    stack.record('a', { group: 'insert', time: 0 });
    stack.seal();
    stack.record('ab', { group: 'insert', time: 10 });
    expect(stack.undo()).toBe('a');
    stack.record('ac', { group: 'insert', time: 20 });
    stack.record('acd', { group: 'insert', time: 30 });
    expect(stack.undo()).toBe('a');
  });

  it('keeps at most limit entries besides the first state, read on every edit', () => {
    let limit = 2;
    const stack = createUndoStack(0, () => ({ limit }));
    stack.record(1);
    stack.record(2);
    stack.record(3);
    expect(stack.undo()).toBe(2);
    expect(stack.undo()).toBe(1);
    expect(stack.undo()).toBeUndefined();
    limit = 5;
    stack.record(9);
    expect(stack.undo()).toBe(1);
  });

  it('rewrites every entry with map(), and starts over with reset()', () => {
    const stack = createUndoStack({ name: 'a' });
    stack.record({ name: 'b' });
    stack.map((state) => ({ name: state.name.toUpperCase() }));
    expect(stack.undo()).toEqual({ name: 'A' });
    stack.reset({ name: 'z' });
    expect(stack.canUndo()).toBe(false);
    expect(stack.canRedo()).toBe(false);
  });
});
