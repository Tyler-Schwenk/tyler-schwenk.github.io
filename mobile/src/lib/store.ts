import { useSyncExternalStore } from "react";

/** anything with a state to read and changes to hear about, like the player. */
export type Readable<T> = {
  getState: () => T;
  subscribe: (listener: () => void) => () => void;
};

export type Store<T> = Readable<T> & { setState: (change: Partial<T>) => void };

/** a small store that works outside react too, for state the player and push code share with the screens. */
export function createStore<T extends object>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    setState: (change) => {
      state = { ...state, ...change };
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

const deaf = () => () => {};

/** a piece of a store. select has to return something stable (a field, not a new object). while not listening, changes don't redraw. */
export function useStore<T, S>(store: Readable<T>, select: (state: T) => S, listening = true): S {
  return useSyncExternalStore(listening ? store.subscribe : deaf, () => select(store.getState()));
}
