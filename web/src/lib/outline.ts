/** A long message, as what comes before its first heading and a part for each heading. */
export interface Outline {
  lead: string;
  parts: { title: string; body: string }[];
}

/** Messages shorter than this are shown whole. */
const LONG = 900;
const LINES = 18;

export function isLong(text: string): boolean {
  return text.length > LONG || text.split('\n').length > LINES;
}

/** Splits a message at its Markdown headings, or at lines that are all bold. Null with fewer than two. */
export function outlineOf(text: string): Outline | null {
  const lead: string[] = [];
  const parts: { title: string; body: string[] }[] = [];
  let code = false;
  for (const line of text.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) code = !code;
    const m = code ? null : /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line) || /^\*\*([^*]+?):?\*\*:?\s*$/.exec(line);
    if (m) parts.push({ title: m[1].replace(/\*\*|`/g, ''), body: [] });
    else (parts.length ? parts[parts.length - 1].body : lead).push(line);
  }
  if (parts.length < 2) return null;
  return { lead: lead.join('\n').trim(), parts: parts.map((p) => ({ title: p.title, body: p.body.join('\n').trim() })) };
}
