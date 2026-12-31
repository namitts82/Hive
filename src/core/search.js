// Text search over the node tree.
import { walk } from './model.js';

// Edited labels can contain non-breaking spaces, so compare on plain single spaces.
const fold = (s) => String(s ?? '').replace(/\s+/g, ' ').toLowerCase();

/** Ids of nodes whose text contains `query` (case-insensitive), in tree order. */
export function findMatches(root, query) {
  const q = fold(query).trim();
  if (!q) return [];
  const ids = [];
  walk(root, (n) => { if (fold(n.text).includes(q)) ids.push(n.id); });
  return ids;
}
