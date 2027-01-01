import type { Agent } from '../api/types';
import { liveSessions } from './agents';

/**
 * How soon an agent gets a message: now, because a session of it runs; now,
 * without a session, because birdie posts to it or starts it; or once someone
 * opens a session.
 */
export type Readiness = 'ready' | 'starts' | 'closed';

export function readinessOf(a: Agent): Readiness {
  if (a.delivery !== 'pull') return 'starts';
  return liveSessions(a).length ? 'ready' : 'closed';
}

/** The same in a few words, for a list of agents. */
export function soonOf(a: Agent): string {
  if (a.delivery === 'webhook') return 'Answers in its own time';
  if (a.delivery === 'acp') return 'Starts when you write';
  return liveSessions(a).length ? 'Ready now' : 'No session open';
}
