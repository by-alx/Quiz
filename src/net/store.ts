import { useSyncExternalStore } from 'react';

/** Minimal observable snapshot that React components can subscribe to. */
export class Store<T> {
  private listeners = new Set<() => void>();
  constructor(protected snapshot: T) {}

  get = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  protected set(changes: Partial<T>) {
    this.snapshot = { ...this.snapshot, ...changes };
    this.listeners.forEach((listener) => listener());
  }
}

export const useStore = <T,>(store: Store<T>) => useSyncExternalStore(store.subscribe, store.get);

export function readStorage<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

/** Saving is a convenience for reloads; the game goes on when storage is unavailable. */
export function writeStorage(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is full or blocked.
  }
}

export const randomId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
