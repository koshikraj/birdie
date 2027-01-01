import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useOverview, useThreads } from '../api/hooks';
import { agentOf, agentsIn, agentsOf, labelOf } from '../lib/agents';
import { closePanel, openPanel } from '../lib/panel';
import { soonOf } from '../lib/readiness';
import { href } from '../lib/router';
import { ago, useNow } from '../lib/time';
import { AgentTile } from './AgentTile';
import { TilePair } from './TilePair';

interface Hit {
  key: string;
  label: string;
  hint: string;
  /** What typing matches against, lowercase. */
  words: string;
  icon?: ReactNode;
  run: () => void;
}

const MOST = 8;

/** Jumps to a thread, a page, or writing to an agent, by typing part of its name. */
export function Find() {
  const o = useOverview().data;
  const threads = useThreads().data?.threads ?? [];
  const now = useNow();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);

  const go = (to: string) => () => {
    closePanel();
    window.location.hash = to;
  };
  const people: Hit[] = agentsOf(o).map((a) => ({
    key: 'agent:' + a.name,
    label: 'Message ' + labelOf(a.name),
    hint: soonOf(a),
    words: ('message ' + labelOf(a.name) + ' ' + a.name).toLowerCase(),
    icon: <AgentTile name={a.name} size={30} />,
    run: () => openPanel({ kind: 'message', to: a.name }),
  }));
  const talks: Hit[] = threads.map((t) => {
    const agents = agentsIn(t.participants.length ? t.participants : [agentOf(t.last_from)]);
    const names = agents.map(labelOf).join(', ');
    return {
      key: 'thread:' + t.id,
      label: t.title || names,
      hint: (t.unread ? 'Unread · ' : '') + names + ' · ' + ago(t.last_at, now),
      words: [t.title, names, agents.join(' '), t.last_text].join(' ').toLowerCase(),
      icon: <TilePair a={agents[0]} b={agents[1]} more={agents.length - 2} size={22} />,
      run: go(href.thread(t.id)),
    };
  });
  const places: Hit[] = [
    { key: 'dashboard', label: 'Dashboard', hint: 'Page', words: 'dashboard home live', run: go(href.dashboard) },
    { key: 'agents', label: 'Agents', hint: 'Page', words: 'agents sessions', run: go(href.agents) },
    { key: 'messages', label: 'Messages', hint: 'Page', words: 'messages threads', run: go(href.messages) },
    { key: 'add', label: 'Add an agent', hint: 'Action', words: 'add an agent connect setup webhook headless', run: () => openPanel({ kind: 'add' }) },
  ];

  const typed = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  // Before you type: the newest threads, then who you can write to.
  const hits = typed.length
    ? [...people, ...places, ...talks].filter((h) => typed.every((w) => h.words.includes(w))).slice(0, MOST)
    : [...talks.slice(0, 4), ...people.slice(0, MOST - 4)];
  const current = Math.min(active, Math.max(0, hits.length - 1));

  useEffect(() => {
    list.current?.children[current]?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  const keyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && hits.length) {
      e.preventDefault();
      setActive((current + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      hits[current]?.run();
    }
  };

  return (
    <div className="find-box">
      <input
        type="text"
        role="combobox"
        className="find-input"
        autoFocus
        aria-label="Find an agent, a thread or a page"
        aria-expanded={hits.length > 0}
        aria-controls="find-list"
        aria-autocomplete="list"
        aria-activedescendant={hits.length ? 'find-' + current : undefined}
        placeholder="Type an agent, a title or a word from a thread"
        autoComplete="off"
        spellCheck={false}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setActive(0);
        }}
        onKeyDown={keyDown}
      />
      <ul ref={list} id="find-list" role="listbox" aria-label="Results" className="find-list">
        {hits.map((h, i) => (
          <li
            key={h.key}
            id={'find-' + i}
            role="option"
            aria-selected={i === current}
            className={'find-row' + (i === current ? ' is-active' : '')}
            onPointerMove={() => i !== current && setActive(i)}
            onPointerDown={(e) => e.preventDefault()}
            onClick={h.run}
          >
            <span className="find-icon">{h.icon}</span>
            <span className="find-label">{h.label}</span>
            <span className="find-hint">{h.hint}</span>
          </li>
        ))}
      </ul>
      {!hits.length && <p className="find-none" role="status">Nothing matches. Try an agent's name or a word from a title.</p>}
      <p className="find-keys" aria-hidden="true">Up and down to move, Enter to open, Esc to close</p>
    </div>
  );
}
