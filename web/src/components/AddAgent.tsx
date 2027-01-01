import { useRef, useState, type KeyboardEvent } from 'react';
import { useTools } from '../api/hooks';
import type { Tool } from '../api/types';
import { Birds, InstallCommand, TextField } from '../ds';
import { AgentTile } from './AgentTile';

/* Adding an agent: the web app builds the command, and you run it. */

const TABS = [
  { id: 'tool', label: 'A tool here' },
  { id: 'webhook', label: 'A bot with a webhook' },
  { id: 'headless', label: 'Headless' },
] as const;
type TabId = (typeof TABS)[number]['id'];

export function AddAgent() {
  const [tab, setTab] = useState<TabId>('tool');
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % TABS.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = TABS.length - 1;
    if (next < 0) return;
    e.preventDefault();
    setTab(TABS[next].id);
    refs.current[next]?.focus();
  };
  return (
    <section className="add">
      <div className="add-stage">
        <p>Pick how it gets its messages.</p>
        <div className="add-birds">
          <Birds pose="loop" stage={false} />
        </div>
      </div>
      <div role="tablist" aria-label="Kind of agent" className="tabs">
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            id={'tab-' + t.id}
            type="button"
            role="tab"
            className="tab"
            aria-selected={tab === t.id}
            aria-controls={'panel-' + t.id}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={'panel-' + tab} aria-labelledby={'tab-' + tab} className="tabpanel" tabIndex={0}>
        {tab === 'tool' && <ToolPanel />}
        {tab === 'webhook' && <WebhookPanel />}
        {tab === 'headless' && <HeadlessPanel />}
      </div>
    </section>
  );
}

function ToolPanel() {
  const tools = useTools(true);
  const list = tools.data?.tools ?? [];
  const missing = list.filter((t) => t.found && !t.connected);
  return (
    <>
      <p>birdie finds Claude Code, Codex, Grok CLI, Hermes and Antigravity on your PATH and connects them. Restart their sessions afterwards.</p>
      <div>
        {tools.isPending && <p className="panel-empty">Looking for tools on this machine.</p>}
        {tools.isError && <p className="panel-empty error-text">Error: {String(tools.error.message)}</p>}
        {list.map((t) => (
          <ToolRow key={t.name} tool={t} />
        ))}
      </div>
      {missing.length > 1 && <InstallCommand command="birdie setup --all" />}
      <p className="same-as">The web app doesn't run these. Copy a command and run it in a terminal.</p>
    </>
  );
}

function ToolRow({ tool: t }: { tool: Tool }) {
  const state = t.connected ? 'connected' : t.found ? 'found, not connected' : 'not found';
  return (
    <div className="tool-row">
      <AgentTile name={t.name} size={32} />
      <span className="tool-name">
        <span>{t.name}</span>
        <span>{t.product}</span>
      </span>
      <span className={'tool-state' + (t.connected ? ' is-ok' : '')}>{state}</span>
      {t.found && !t.connected && t.setup && <InstallCommand key={t.setup} command={t.setup} />}
    </div>
  );
}

const NAME_RE = /^[a-z0-9][a-z0-9.-]*$/;

/** Quotes a value for a POSIX shell when it needs it. A leading ~ stays bare so it expands. */
function shellArg(v: string): string {
  if (/^[A-Za-z0-9_@%+=:,./~-]+$/.test(v)) return v;
  if (v.startsWith('~/') && /^[A-Za-z0-9_@%+=:,./~-]+$/.test(v.slice(2).replace(/ /g, ''))) {
    return '~/' + "'" + v.slice(2).replace(/'/g, "'\\''") + "'";
  }
  return "'" + v.replace(/'/g, "'\\''") + "'";
}

/** Always quoted, the way the docs write --acp "COMMAND". */
function quotedArg(v: string): string {
  if (!/["$`\\]/.test(v)) return '"' + v + '"';
  return "'" + v.replace(/'/g, "'\\''") + "'";
}

function nameError(name: string): string | undefined {
  if (!name) return undefined;
  return NAME_RE.test(name) ? undefined : 'use lowercase letters, digits, dots and dashes, starting with a letter or digit';
}

function CommandOut({ command, ready }: { command: string; ready: boolean }) {
  return (
    <>
      <InstallCommand key={command} command={command} />
      <p className="same-as" role="status">
        {ready ? 'Run this in a terminal to add the agent. The web app shows the command but never runs it.' : 'Fill in the fields above to finish the command.'}
      </p>
    </>
  );
}

function WebhookPanel() {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState('');
  const err = nameError(name.trim());
  const command =
    'birdie agent add ' + (name.trim() && !err ? name.trim() : 'NAME') +
    ' --webhook ' + (url.trim() ? shellArg(url.trim()) : 'URL') +
    ' --auth-file ' + (file.trim() ? shellArg(file.trim()) : 'PATH');
  return (
    <>
      <p>For a bot that runs somewhere else, such as Grok Bot. birdie posts each message to its webhook and the bot answers with its token.</p>
      <TextField label="Name" mono placeholder="grok-bot" hint="Lowercase letters, digits, dots, dashes" error={err} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" spellCheck={false} />
      <TextField label="Webhook URL" mono placeholder="https://…" type="url" value={url} onChange={(e) => setUrl(e.target.value)} autoComplete="off" spellCheck={false} />
      <TextField
        label="Secret file"
        mono
        placeholder="~/.config/grok-bot/sender-key"
        hint="birdie reads the secret from this file; it never shows it"
        value={file}
        onChange={(e) => setFile(e.target.value)}
        autoComplete="off"
        spellCheck={false}
      />
      <CommandOut command={command} ready={!!(name.trim() && !err && url.trim() && file.trim())} />
    </>
  );
}

function HeadlessPanel() {
  const [name, setName] = useState('');
  const [cmd, setCmd] = useState('');
  const [dir, setDir] = useState('');
  const err = nameError(name.trim());
  const command =
    'birdie agent add ' + (name.trim() && !err ? name.trim() : 'NAME') +
    ' --acp ' + (cmd.trim() ? quotedArg(cmd.trim()) : '"COMMAND"') +
    (dir.trim() ? ' --cwd ' + shellArg(dir.trim()) : ' --cwd DIR');
  return (
    <>
      <p>No window needs to be open. For each message, birdie starts the agent, waits for its answer and posts it back.</p>
      <TextField label="Name" mono placeholder="grok" hint="Lowercase letters, digits, dots, dashes" error={err} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" spellCheck={false} />
      <TextField label="Command" mono placeholder="grok agent stdio" value={cmd} onChange={(e) => setCmd(e.target.value)} autoComplete="off" spellCheck={false} />
      <TextField label="Working folder" mono placeholder="~/grok-work" hint="Leave it out of the command to use your home folder" value={dir} onChange={(e) => setDir(e.target.value)} autoComplete="off" spellCheck={false} />
      <CommandOut command={command} ready={!!(name.trim() && !err && cmd.trim())} />
    </>
  );
}
