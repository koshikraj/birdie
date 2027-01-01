import { useMemo, useState } from 'react';
import { useOverview } from '../api/hooks';
import type { Agent } from '../api/types';
import { SessionStateMark } from '../components/bits';
import { LoopBird } from '../components/LoopBird';
import { Signal } from '../components/Signal';
import { Button, InstallCommand } from '../ds';
import { agentsOf, homePath, identity, labelOf, liveSessions, peersOf } from '../lib/agents';
import { openPanel } from '../lib/panel';
import { readinessOf, type Readiness } from '../lib/readiness';
import { href } from '../lib/router';
import { errorText } from '../lib/status';
import { ago, ms, span, until, useNow } from '../lib/time';

/** Agents by how soon they get a message, soonest first. */
const GROUPS: { id: Readiness; title: string; sub: string }[] = [
  { id: 'ready', title: 'Ready now', sub: 'A session is running, so they get a message right away.' },
  { id: 'starts', title: 'No session needed', sub: 'birdie reaches them whenever you write.' },
  { id: 'closed', title: 'No session open', sub: 'birdie keeps their messages until one opens.' },
];

export function AgentsPage() {
  const overview = useOverview();
  const o = overview.data;
  const now = useNow();
  const agents = agentsOf(o);
  const peers = useMemo(() => peersOf(o?.pairs ?? []), [o]);

  return (
    <>
      <div className="page-head-row">
        <div className="page-head">
          <h1 className="page-title">Agents</h1>
          <p className="page-lede">Everyone birdie can reach on this machine, and how soon they get a message.</p>
        </div>
        <div className="actions">
          <Button kind="secondary" onClick={() => openPanel({ kind: 'add' })}>Add an agent</Button>
        </div>
      </div>

      {!o && (overview.isError ? <p className="panel">{String(overview.error.message)}</p> : <div className="panel"><Signal label="Loading agents" /></div>)}
      {o && !agents.length && (
        <div className="panel">
          <h2 className="panel-title">No agents yet</h2>
          <p className="agent-does">Run this in a terminal to connect the agents on this machine:</p>
          <InstallCommand command="birdie onboard" />
        </div>
      )}
      {GROUPS.map((g) => {
        const list = agents.filter((a) => readinessOf(a) === g.id);
        if (!list.length) return null;
        return (
          <section key={g.id} aria-labelledby={'group-' + g.id} className="agent-group">
            <header className="agent-group-head">
              <h2 id={'group-' + g.id} className="panel-title">{g.title}</h2>
              <p>{g.sub}</p>
            </header>
            <ul>
              {list.map((a) => (
                <AgentRow key={a.name} agent={a} now={now} peers={peers.get(a.name) || []} />
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

/** What an agent is up to, in a few words. */
function stateOf(a: Agent): string {
  const live = liveSessions(a);
  const n = a.health.waiting;
  const waiting = n ? n + (n === 1 ? ' message' : ' messages') + ' waiting' : '';
  if (a.delivery === 'webhook') return waiting || 'Reached by webhook';
  if (a.delivery === 'acp') return waiting || 'birdie starts it';
  if (!live.length) return waiting || 'Nothing waiting';
  const needs = live.filter((s) => s.state === 'waiting').length;
  const busy = live.filter((s) => s.state === 'busy').length;
  const parts = [live.length + (live.length === 1 ? ' session' : ' sessions')];
  if (needs) parts.push(needs + (needs === 1 ? ' needs you' : ' need you'));
  else if (busy) parts.push(busy + ' busy');
  if (waiting) parts.push(waiting);
  return parts.join(', ');
}

function AgentRow({ agent: a, now, peers }: { agent: Agent; now: number; peers: string[] }) {
  const live = liveSessions(a);
  // Running sessions show without a click; the rest of an agent waits for one.
  const [open, setOpen] = useState(live.length > 0);
  const [showStopped, setShowStopped] = useState(false);
  const h = a.health;
  const id = identity(a.name);
  const name = a.label || a.name;
  const does = a.description || (id.product !== a.name ? id.product + ' on this machine' : '');
  const stopped = a.sessions.filter((s) => !s.live);
  const sessions = showStopped ? a.sessions : live;
  const oldest = ms(h.oldest);
  const moreId = 'agent-more-' + a.name.replace(/[^a-zA-Z0-9_-]/g, '-');
  const needsYou = live.some((s) => s.state === 'waiting');
  return (
    <li className={'agent-item' + (h.error ? ' is-problem' : '')}>
      <div className="agent-line">
        <button type="button" className="agent-open" aria-expanded={open} aria-controls={moreId} onClick={() => setOpen((v) => !v)}>
          <span className="agent-stage">
            <LoopBird name={a.name} width={58} className="agent-stage-bird" />
          </span>
          <span className="agent-who">
            <span className="agent-name">{name}</span>
            {does && <span className="agent-does">{does}</span>}
          </span>
          <svg className="agent-chevron" aria-hidden="true" viewBox="0 0 16 16" width="16" height="16">
            <path d="M6 3.5l4.5 4.5L6 12.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <span className="agent-state">{needsYou ? <span className="chip chip-attention">{stateOf(a)}</span> : stateOf(a)}</span>
        <button type="button" className="ghost-button" aria-label={'Message ' + name} onClick={() => openPanel({ kind: 'message', to: a.name })}>
          Message
        </button>
      </div>

      {h.error && (
        <div className="agent-problem">
          <p>
            Error: the last delivery failed {ago(h.error_at, now)}: {errorText(h.error)}.{' '}
            {h.retry ? (until(h.retry, now) === 'now' ? 'The next try is due.' : 'Next try ' + until(h.retry, now) + '.') : 'birdie gave up on that message.'}
            {h.gave_up > 0 ? ' ' + h.gave_up + (h.gave_up === 1 ? ' message' : ' messages') + ' given up on in the last day.' : ''}
          </p>
          {h.error_id && <a href={href.thread(h.error_id)}>Open thread</a>}
        </div>
      )}

      <div id={moreId} className="agent-more" hidden={!open}>
        {sessions.length > 0 && (
          <ul className="agent-sessions" aria-label={'Sessions of ' + name}>
            {sessions.map((s) => (
              <li key={s.id} className={s.live ? undefined : 'is-stopped'}>
                <span className="agent-session-name">
                  {s.name || s.id.slice(0, 8)}
                  {s.default && s.live && <span className="muted"> · default</span>}
                </span>
                <span className="agent-session-state">
                  <SessionStateMark session={s} now={now} />
                </span>
                <span className="agent-session-where" title={homePath(s.cwd)}>
                  {homePath(s.cwd) || 'unknown folder'}
                  {s.branch && ' on ' + s.branch}
                </span>
              </li>
            ))}
          </ul>
        )}
        <dl className="agent-facts">
          <div>
            <dt>Queued for it</dt>
            <dd>{h.waiting ? h.waiting + (oldest !== null ? ', oldest ' + span(now - oldest) : '') : 'none'}</dd>
          </div>
          <div>
            <dt>Last delivered</dt>
            <dd>{ago(h.delivered, now)}</dd>
          </div>
          <div>
            <dt>Talks to</dt>
            <dd>{peers.length ? peers.map(labelOf).join(', ') : 'nobody today'}</dd>
          </div>
          <div>
            <dt>Name on the bus</dt>
            <dd className="mono">{a.name}</dd>
          </div>
        </dl>
        {stopped.length > 0 && (
          <button type="button" className="link-button" aria-pressed={showStopped} onClick={() => setShowStopped((v) => !v)}>
            {showStopped ? 'Hide stopped sessions' : 'Show ' + stopped.length + (stopped.length === 1 ? ' session' : ' sessions') + ' stopped in the last day'}
          </button>
        )}
      </div>
    </li>
  );
}
