import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ApiFailure, api } from './api/client';
import { startEvents } from './api/events';
import { useOverview } from './api/hooks';
import { AddAgent } from './components/AddAgent';
import { Dialog, SheetHead } from './components/Dialog';
import { Find } from './components/Find';
import { NewMessage } from './components/NewMessage';
import { Banner, CenterPage, Footer, Header, SignIn, TabBar } from './components/Shell';
import { Logo } from './ds';
import { connection, useConnection } from './lib/connection';
import { closePanel, openPanel, usePanel } from './lib/panel';
import { useRoute } from './lib/router';
import { AgentsPage } from './pages/Agents';
import { DashboardPage } from './pages/Dashboard';
import { MessagesPage } from './pages/Messages';
import { Signal } from './components/Signal';

/**
 * `birdie ui` opens /ui/#login=CODE. The code is swapped for a cookie, and
 * taken out of the address bar first so it never lingers in history.
 */
async function signInNow() {
  let note = '';
  const m = window.location.hash.match(/(?:^#|[&/?])login=([^&]+)/);
  if (m) {
    let code = m[1];
    try {
      code = decodeURIComponent(code);
    } catch {
      // Use it as it is.
    }
    window.history.replaceState(null, '', window.location.pathname + window.location.search + '#/');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    try {
      await api.login(code);
    } catch (err) {
      // An old link doesn't sign you out: say so only if you aren't signed in already.
      if (err instanceof ApiFailure && err.status >= 400 && err.status < 500) note = 'That sign-in link has expired or was already used.';
    }
  }
  try {
    await api.checkSignedIn();
    connection.signedIn();
  } catch (err) {
    if (err instanceof ApiFailure && err.status === 401) {
      connection.signedOut(note);
      return;
    }
    // birdie isn't reachable: show the app with its banner. A 401 later still shows sign-in.
    connection.signedIn();
  }
}

// One sign-in at a time, so a second call can't ask /me before the login lands.
let inflight: Promise<void> | null = null;
function signIn(): Promise<void> {
  if (!inflight) inflight = signInNow().finally(() => (inflight = null));
  return inflight;
}

export function App() {
  const conn = useConnection();

  useEffect(() => {
    signIn();
    const onHash = () => {
      if (/login=/.test(window.location.hash)) signIn();
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (conn.auth === 'checking') {
    return (
      <CenterPage>
        <Logo variant="lockup" size={40} />
        <Signal label="Connecting to birdie" />
      </CenterPage>
    );
  }
  if (conn.auth === 'signed-out') return <SignIn note={conn.authNote} />;
  return <SignedIn />;
}

function SignedIn() {
  const client = useQueryClient();
  const route = useRoute();
  const overview = useOverview();

  useEffect(() => startEvents(client), [client]);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'k' || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      e.preventDefault();
      openPanel({ kind: 'find' });
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  useEffect(() => {
    const names = { dashboard: 'birdie', agents: 'Agents · birdie', messages: 'Messages · birdie' };
    document.title = names[route.page];
  }, [route.page]);

  return (
    <div className="app">
      <a className="skip-link" href="#main" onClick={(e) => {
        e.preventDefault();
        document.getElementById('main')?.focus();
      }}>
        Skip to content
      </a>
      <Header route={route} />
      <Banner />
      <main id="main" tabIndex={-1} className="app-main">
        {route.page === 'dashboard' && <DashboardPage />}
        {route.page === 'agents' && <AgentsPage />}
        {route.page === 'messages' && <MessagesPage id={route.id} />}
      </main>
      <Footer version={overview.data?.version} />
      <TabBar route={route} />
      <Panels />
    </div>
  );
}

/** Whatever is open over the page. */
function Panels() {
  const panel = usePanel();
  if (!panel) return null;
  if (panel.kind === 'find') {
    return (
      <Dialog key="find" kind="box" label="Find" onClose={closePanel}>
        <Find />
      </Dialog>
    );
  }
  const title = panel.kind === 'add' ? 'Add an agent' : 'New message';
  return (
    <Dialog key={panel.kind} kind="sheet" label={title} onClose={closePanel}>
      <SheetHead title={title} onClose={closePanel} />
      {panel.kind === 'add' ? <AddAgent /> : <NewMessage to={panel.to} text={panel.text} />}
    </Dialog>
  );
}
