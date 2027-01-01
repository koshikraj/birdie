import { useEffect, useState } from 'react';
import { openPanel, type Panel } from './panel';

export type Route = { page: 'dashboard' } | { page: 'agents' } | { page: 'messages'; id?: string };

function partsOf(hash: string): string[] {
  const path = hash.replace(/^#/, '').split('?')[0];
  return path.split('/').filter(Boolean).map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });
}

export function parseHash(hash: string): Route {
  const parts = partsOf(hash);
  if (parts[0] === 'agents') return { page: 'agents' };
  if (parts[0] === 'messages') return { page: 'messages', id: parts[1] || undefined };
  return { page: 'dashboard' };
}

/** The panel a link opens, for the links that open one instead of a page. */
function panelOf(hash: string): Panel | null {
  const parts = partsOf(hash);
  if (parts[0] !== 'agents') return null;
  if (parts[1] === 'to' && parts[2]) return { kind: 'message', to: parts[2] };
  if (parts[1] === 'send') return { kind: 'message' };
  if (parts[1] === 'add') return { kind: 'add' };
  return null;
}

export const href = {
  dashboard: '#/',
  agents: '#/agents',
  /** Opens the new message panel over the page you're on. */
  send: '#/agents/send',
  /** Opens the panel for adding an agent over the page you're on. */
  add: '#/agents/add',
  /** Opens the new message panel with that agent picked. */
  agent: (name: string) => '#/agents/to/' + encodeURIComponent(name),
  messages: '#/messages',
  thread: (id: string) => '#/messages/' + encodeURIComponent(id),
};

/** The page on screen, which a link to a panel stays on. */
let page = href.agents;

function settle(): Route {
  const panel = panelOf(window.location.hash);
  if (panel) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search + page);
    openPanel(panel);
  } else {
    page = window.location.hash || href.dashboard;
  }
  return parseHash(page);
}

/** The current hash route, kept in step with the address bar. */
export function useRoute(): Route {
  const [route, setRoute] = useState(settle);
  useEffect(() => {
    const on = () => setRoute(settle());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
