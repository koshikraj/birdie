import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { keys, useOverview } from '../api/hooks';
import type { Agent, Overview } from '../api/types';
import { Button, Letter } from '../ds';
import { agentOf, agentsOf, defaultSession, homePath, labelOf, liveSessions, sessionWho } from '../lib/agents';
import { focusReplyIn } from '../lib/compose';
import { closePanel } from '../lib/panel';
import { readinessOf, soonOf } from '../lib/readiness';
import { href } from '../lib/router';
import { errorText } from '../lib/status';
import { AgentTile } from './AgentTile';
import { Select } from './Select';

interface Draft {
  to: string;
  session: string;
  title: string;
  text: string;
}

/**
 * What you were writing, kept while the panel is closed. It lasts until the page
 * reloads. A message that starts with given text, such as a question about a
 * thread, has a draft of its own, so neither replaces the other.
 */
const drafts = new Map<string, Draft>();

function draftFor(start: string): Draft {
  let d = drafts.get(start);
  if (!d) drafts.set(start, (d = { to: '', session: '', title: '', text: start }));
  return d;
}

/** Where a message to that agent goes, and how soon it's seen. */
function resolve(a: Agent, session: string): string {
  const name = labelOf(a.name);
  let s: string;
  let waiting = false;
  if (a.delivery === 'webhook') {
    s = 'Goes to ' + name + "'s webhook. It answers in its own time.";
  } else if (a.delivery === 'acp') {
    s = 'birdie starts ' + name + ' for it, waits for the answer and posts it back.';
  } else {
    const live = liveSessions(a);
    const def = defaultSession(a);
    const picked = live.find((x) => x.id === session);
    const target = picked ?? def?.session;
    if (target) {
      s = 'Goes to ' + sessionWho(target) + (picked && picked.id !== def?.session.id ? '.' : ', ' + def?.why + '.');
      waiting = target.state === 'waiting';
    } else if (live.length) {
      s = 'Goes to one of the ' + live.length + ' sessions of ' + name + '.';
    } else s = 'No session of ' + name + ' is running, so birdie keeps it until one starts.';
  }
  if (waiting) s += ' That session is waiting for your answer, so it sees this once you answer it.';
  if (a.health.error) s += ' Its deliveries are failing right now (' + errorText(a.health.error, 80) + '), so it may wait while birdie retries.';
  return s;
}

/** Agents you can write to, the ones that get a message soonest first. */
function targets(o: Overview | undefined): Agent[] {
  const rank = { ready: 0, starts: 1, closed: 2 };
  return agentsOf(o)
    .map((a, i) => ({ a, i }))
    .sort((x, y) => rank[readinessOf(x.a)] - rank[readinessOf(y.a)] || x.i - y.i)
    .map((x) => x.a);
}

/** Starts a thread with an agent, from any page. */
export function NewMessage({ to: asked, text: start = '' }: { to?: string; text?: string }) {
  const draft = draftFor(start);
  const client = useQueryClient();
  const o = useOverview().data;
  const agents = targets(o);
  const [to, setTo] = useState(asked ? agentOf(asked) : draft.to);
  const [session, setSession] = useState(asked ? '' : draft.session);
  const [title, setTitle] = useState(draft.title);
  const [text, setText] = useState(draft.text);
  const [invalid, setInvalid] = useState(false);
  const [sendError, setSendError] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    Object.assign(draft, { to, session, title, text });
  }, [draft, to, session, title, text]);

  // With someone picked already, the next thing to do is write; otherwise it's picking someone.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (!asked && !draft.text) {
      form.current?.querySelector<HTMLInputElement>('input[type=radio]:checked')?.focus();
      return;
    }
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [asked]);

  const agent = agents.find((a) => a.name === to) ?? agents[0];
  const live = agent?.delivery === 'pull' ? liveSessions(agent) : [];
  const def = agent && defaultSession(agent)?.session;
  const picked = live.find((s) => s.id === session) ?? def ?? live[0];

  const mutation = useMutation({
    mutationFn: api.send,
    onSuccess: (result) => {
      drafts.delete(start);
      client.invalidateQueries({ queryKey: keys.overview });
      client.invalidateQueries({ queryKey: keys.threads });
      // The conversation goes on in its thread, where the answer will come.
      const thread = result.thread_id || result.id;
      focusReplyIn(thread);
      closePanel();
      window.location.hash = href.thread(thread);
    },
    onError: (err) => setSendError(err instanceof Error ? err.message : String(err)),
  });

  const submit = (e: FormEvent | { preventDefault(): void }) => {
    e.preventDefault();
    if (!agent || mutation.isPending) return;
    if (!text.trim()) {
      setInvalid(true);
      box.current?.focus();
      return;
    }
    setSendError('');
    // The bare name already reaches the default session.
    const address = live.length > 1 && picked && picked.id !== def?.id ? agent.name + '/' + picked.id : agent.name;
    mutation.mutate({ to: address, content: text.trim(), title: title.trim() || undefined });
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="sheet-form">
      <fieldset className="picks-field">
        <legend>To</legend>
        {!agents.length && <p className="field-note">{o ? 'No agents yet. Add one first.' : 'Loading agents.'}</p>}
        <div className="picks">
          {agents.map((a) => (
            <label key={a.name} className={'pick' + (readinessOf(a) === 'closed' ? ' is-closed' : '')}>
              <input
                type="radio"
                name="new-message-to"
                className="visually-hidden"
                checked={agent?.name === a.name}
                onChange={() => {
                  setTo(a.name);
                  setSession('');
                }}
              />
              <AgentTile name={a.name} size={30} />
              <span className="pick-text">
                <span className="pick-name">{labelOf(a.name)}</span>
                <span className="pick-soon">{soonOf(a)}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {live.length > 1 && picked && (
        <div className="field">
          <label id="new-session-label" onClick={() => document.getElementById('new-session')?.focus()}>Session</label>
          <Select
            id="new-session"
            labelledBy="new-session-label"
            value={picked.id}
            onChange={setSession}
            options={live.map((s) => ({
              value: s.id,
              // Two sessions can share a name, such as two windows in one folder; their ids tell them apart.
              label: !s.name ? 'Session ' + s.id.slice(0, 8) : live.filter((x) => x.name === s.name).length > 1 ? s.name + ' · ' + s.id.slice(0, 8) : s.name,
              hint: [s.id === def?.id ? 'default' : '', s.state === 'waiting' ? 'needs you' : s.state, s.branch, homePath(s.cwd)].filter(Boolean).join(' · '),
            }))}
          />
        </div>
      )}
      <div className="field">
        <label htmlFor="new-text">Message</label>
        <textarea
          id="new-text"
          ref={box}
          className="textarea"
          rows={6}
          aria-invalid={invalid}
          aria-describedby={invalid ? 'new-text-error' : 'new-note'}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (invalid) setInvalid(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit(e);
          }}
          placeholder="Ask for something the agent can do on its own. It can't see your other threads."
        />
        {invalid && (
          <span id="new-text-error" className="field-error">
            Error: write a message first.
          </span>
        )}
      </div>
      <div className="field">
        <label htmlFor="new-title">
          Title <span className="field-optional">(optional)</span>
        </label>
        <input
          id="new-title"
          className="textarea text-input"
          value={title}
          maxLength={100}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Left empty, it's named after your message"
        />
      </div>
      {agent && (
        <div id="new-note" className="send-note">
          <Letter tone="request" size={28} />
          <span>{resolve(agent, picked?.id ?? '')}</span>
        </div>
      )}
      <div role="alert">
        {sendError && <p className="field-error send-error">Error: {sendError}. Your message is still in the box, so you can try again.</p>}
      </div>
      <Button kind="primary" type="submit" disabled={mutation.isPending || !agent}>
        {mutation.isPending ? 'Sending' : agent ? 'Send to ' + labelOf(agent.name) : 'Send'}
      </Button>
    </form>
  );
}
