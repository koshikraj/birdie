import { useId, useMemo, useState } from 'react';
import { isLong, outlineOf } from '../lib/outline';

/**
 * A message's text. A long one folds: to its opening and its headings when it
 * has some, each of which opens on its own, or else to its first lines.
 */
export function MessageText({ text }: { text: string }) {
  const long = useMemo(() => isLong(text), [text]);
  const outline = useMemo(() => (long ? outlineOf(text) : null), [long, text]);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set());
  const id = useId();

  if (!long) return <>{text}</>;
  if (!outline) {
    return (
      <>
        <div id={id} className={all ? undefined : 'fold'}>{text}</div>
        <button type="button" className="fold-more" aria-expanded={all} aria-controls={id} onClick={(e) => { e.stopPropagation(); setAll((v) => !v); }}>
          {all ? 'Show less' : 'Show all of it'}
        </button>
      </>
    );
  }
  const every = open.size === outline.parts.length;
  return (
    <>
      {outline.lead}
      <div className="fold-parts">
        {outline.parts.map((p, i) => {
          const on = open.has(i);
          return (
            <div key={i} className="fold-part">
              <button
                type="button"
                className="fold-title"
                aria-expanded={on}
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen((s) => {
                    const next = new Set(s);
                    if (!next.delete(i)) next.add(i);
                    return next;
                  });
                }}
              >
                <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14">
                  <path d="M6 3.5l4.5 4.5L6 12.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {p.title}
              </button>
              {on && p.body && <div className="fold-body">{p.body}</div>}
            </div>
          );
        })}
      </div>
      <button
        type="button"
        className="fold-more"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(every ? new Set() : new Set(outline.parts.map((_, i) => i)));
        }}
      >
        {every ? 'Close all parts' : 'Open all ' + outline.parts.length + ' parts'}
      </button>
    </>
  );
}
