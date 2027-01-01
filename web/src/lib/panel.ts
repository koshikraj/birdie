import { useSyncExternalStore } from 'react';

/** What's open over the page: writing a message, adding an agent, or finding something. */
export type Panel =
  | {
      kind: 'message';
      /** The agent, or agent/session, to write to. */
      to?: string;
      /** What the message starts with, unless you have a draft already. */
      text?: string;
    }
  | { kind: 'add' }
  | { kind: 'find' };

let panel: Panel | null = null;
const listeners = new Set<() => void>();

function set(next: Panel | null) {
  panel = next;
  listeners.forEach((l) => l());
}

export const openPanel = (next: Panel) => set(next);
export const closePanel = () => set(null);

/** The open panel, or null. Panels open over any page and leave it where it was. */
export function usePanel(): Panel | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => panel,
  );
}
