/**
 * Snapshot-based undo/redo stack.
 *
 * The project is immutable, so each committed state is a cheap structural
 * share of the previous one. Consecutive commits with the same coalesce key
 * (e.g. dragging a slider) replace the present instead of stacking a new
 * entry, so history stays human-undoable.
 */

export interface History<T> {
  present: T;
  past: readonly T[];
  future: readonly T[];
  /** Depth cap for `past`. */
  limit: number;
  /** Coalesce bookkeeping: key of the last commit + when it happened. */
  lastKey?: string;
  lastAt?: number;
}

export const HISTORY_LIMIT = 100;
export const COALESCE_MS = 700;

export function createHistory<T>(present: T, limit = HISTORY_LIMIT): History<T> {
  return { present, past: [], future: [], limit };
}

export interface CommitOptions {
  /** Commits sharing this key within `COALESCE_MS` collapse into one. */
  coalesceKey?: string;
  coalesceMs?: number;
}

export function commit<T>(h: History<T>, next: T, opts: CommitOptions = {}): History<T> {
  if (Object.is(next, h.present)) return h;

  const now = Date.now();
  const window = opts.coalesceMs ?? COALESCE_MS;
  const canCoalesce =
    opts.coalesceKey !== undefined &&
    h.lastKey === opts.coalesceKey &&
    h.lastAt !== undefined &&
    now - h.lastAt <= window &&
    h.past.length > 0;

  if (canCoalesce) {
    return { ...h, present: next, future: [], lastAt: now };
  }

  const past = [...h.past, h.present].slice(-h.limit);
  return {
    ...h,
    present: next,
    past,
    future: [],
    lastKey: opts.coalesceKey,
    lastAt: opts.coalesceKey !== undefined ? now : undefined,
  };
}

export function undo<T>(h: History<T>): History<T> {
  if (h.past.length === 0) return h;
  const past = h.past.slice(0, -1);
  return { ...h, present: h.past[h.past.length - 1], past, future: [h.present, ...h.future], lastKey: undefined, lastAt: undefined };
}

export function redo<T>(h: History<T>): History<T> {
  if (h.future.length === 0) return h;
  const [next, ...future] = h.future;
  return { ...h, present: next, past: [...h.past, h.present].slice(-h.limit), future, lastKey: undefined, lastAt: undefined };
}

export function canUndo<T>(h: History<T>): boolean {
  return h.past.length > 0;
}

export function canRedo<T>(h: History<T>): boolean {
  return h.future.length > 0;
}

/** Replace the present without touching history (project import / reset). */
export function resetHistory<T>(present: T, limit = HISTORY_LIMIT): History<T> {
  return createHistory(present, limit);
}
