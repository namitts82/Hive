// Node label <-> DOM: draws text with hyperlinks, reads it back, handles paste.
import { safeHref, findLinks, normalizeLinks } from '../core/links.js';

const BLOCK_TAGS = /^(?:BR|P|DIV|LI|UL|OL|TR|TD|TH|TABLE|H[1-6]|BLOCKQUOTE|PRE)$/;
const IGNORED_TAGS = /^(?:STYLE|SCRIPT|TEMPLATE)$/;

function buildContent(text, links) {
  const frag = document.createDocumentFragment();
  let pos = 0;
  for (const { start, end, href } of normalizeLinks(text, links)) {
    if (start > pos) frag.append(text.slice(pos, start));
    const a = document.createElement('a');
    a.href = href;
    a.title = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = text.slice(start, end);
    frag.append(a);
    pos = end;
  }
  if (pos < text.length) frag.append(text.slice(pos));
  return frag;
}

/** Draw a node's text. Unchanged labels keep their DOM so a mousedown re-render
 *  doesn't replace a link before its click arrives. */
export function renderLabel(label, node, force = false) {
  const key = JSON.stringify([node.text, node.links]);
  if (!force && label._key === key) return;
  label._key = key;
  label.replaceChildren(buildContent(String(node.text ?? ''), node.links));
}

/** Read an edited label back into { text, links }, trimmed. */
export function readLabel(label) {
  let raw = '';
  const links = [];
  const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const { data, parentElement } = walker.currentNode;
    const href = parentElement.closest('a[href]')?.getAttribute('href');
    if (href) links.push({ start: raw.length, end: raw.length + data.length, href });
    raw += data;
  }
  const text = raw.trim();
  const offset = raw.length - raw.trimStart().length;
  const shifted = links.map((l) => ({
    ...l, start: Math.max(0, l.start - offset), end: l.end - offset,
  }));
  return { text, links: normalizeLinks(text, shifted) };
}

/** Flatten clipboard HTML to a single line, keeping its hyperlinks. */
function readHtml(html) {
  let text = '';
  const links = [];
  const push = (chunk, href) => {
    let s = chunk.replace(/\s+/g, ' ');
    if (!text || text.endsWith(' ')) s = s.replace(/^ /, '');
    if (href && s) links.push({ start: text.length, end: text.length + s.length, href });
    text += s;
  };
  const visit = (node, href) => {
    if (node.nodeType === Node.TEXT_NODE) { push(node.data, href); return; }
    if (node.nodeType !== Node.ELEMENT_NODE || IGNORED_TAGS.test(node.tagName)) return;
    const isBlock = BLOCK_TAGS.test(node.tagName);
    if (isBlock) push(' ');
    const own = node.tagName === 'A' ? safeHref(node.getAttribute('href')) : href;
    node.childNodes.forEach((c) => visit(c, own));
    if (isBlock) push(' ');
  };
  visit(new DOMParser().parseFromString(html, 'text/html').body, null);
  text = text.trimEnd();
  return { text, links: normalizeLinks(text, links) };
}

function readClipboard(data) {
  const plain = data.getData('text/plain');
  const href = safeHref(plain);
  if (href) {
    const text = plain.trim();
    return { text, links: [{ start: 0, end: text.length, href }] };
  }
  const rich = readHtml(data.getData('text/html'));
  if (rich.links.length) return rich;
  const text = plain.replace(/^[\r\n]+|[\r\n]+$/g, '').replace(/\s*[\r\n]+\s*/g, ' ');
  return { text, links: findLinks(text) };
}

/** Paste into a label being edited. A lone link pasted over highlighted text turns
 *  that text into a hyperlink, unless `replaceSelection` is set. */
export function pasteIntoLabel(e, replaceSelection = false) {
  e.preventDefault();
  const { text, links } = readClipboard(e.clipboardData);
  if (!text) return;
  const sel = window.getSelection();
  const isLoneLink = links.length === 1 && links[0].start === 0 && links[0].end === text.length;

  // execCommand is deprecated but is the only way to keep native undo while editing.
  if (isLoneLink && !sel.isCollapsed && !replaceSelection) {
    document.execCommand('createLink', false, links[0].href);
    sel.collapseToEnd();
  } else if (links.length) {
    const holder = document.createElement('div');
    holder.append(buildContent(text, links));
    document.execCommand('insertHTML', false, holder.innerHTML);
  } else {
    document.execCommand('insertText', false, text);
  }
}
