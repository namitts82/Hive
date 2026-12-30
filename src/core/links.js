// Hyperlinks inside node text, stored as [{ start, end, href }] character ranges.

const LINK_START = /^(?:https?:\/\/|www\.|mailto:)/i;
const LINK_IN_TEXT = /\b(?:https?:\/\/|www\.|mailto:)[^\s<>"]+/gi;

/** Normalised URL if `value` is a single http(s), www. or mailto link, else null. */
export function safeHref(value) {
  if (typeof value !== 'string') return null;
  const s = value.trim();
  // The allow-list keeps javascript:, data: etc. out, including from opened files.
  if (!LINK_START.test(s) || /\s/.test(s)) return null;
  try {
    return new URL(/^www\./i.test(s) ? 'https://' + s : s).href;
  } catch {
    return null;
  }
}

/** Find bare URLs in running text, leaving sentence punctuation out of the link. */
export function findLinks(text) {
  const links = [];
  for (const m of text.matchAll(LINK_IN_TEXT)) {
    let url = m[0].replace(/[.,;:!?'\]]+$/, '');
    if (url.endsWith(')') && !url.includes('(')) url = url.replace(/[).,;:!?'\]]+$/, '');
    const href = safeHref(url);
    if (href) links.push({ start: m.index, end: m.index + url.length, href });
  }
  return links;
}

/** Drop invalid ranges, clamp to the text, trim whitespace and merge split links. */
export function normalizeLinks(text, links) {
  if (!Array.isArray(links)) return [];
  const out = [];
  const sorted = links
    .filter((l) => l && Number.isInteger(l.start) && Number.isInteger(l.end))
    .sort((a, b) => a.start - b.start);
  let pos = 0;
  for (const link of sorted) {
    const href = safeHref(link.href);
    let start = Math.max(link.start, pos);
    let end = Math.min(link.end, text.length);
    while (start < end && /\s/.test(text[start])) start++;
    while (end > start && /\s/.test(text[end - 1])) end--;
    if (!href || start >= end) continue;
    const prev = out[out.length - 1];
    if (prev && prev.href === href && !text.slice(prev.end, start).trim()) prev.end = end;
    else out.push({ start, end, href });
    pos = end;
  }
  return out;
}
