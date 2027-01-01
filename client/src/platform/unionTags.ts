import type { UnionView } from '../../../shared/union/types.ts';

// Only index unambiguous names. Authoritative identity and all actions still use opaque handles.
const tags = new Map<string, string>();
export function knownTags(view: UnionView): [string, string][] {
  const seen = new Map<string, string>();
  for (const person of view.people) {
    const before = seen.get(person.name);
    seen.set(person.name, before === undefined || before === person.tag ? person.tag : '');
  }

  return [...seen].filter(([, tag]) => tag !== '');
}
export function updateUnionTags(entries: [string, string][]) {
  tags.clear();
  for (const [name, tag] of entries) tags.set(name, tag);
}
export function unionTag(name: string): string {
  return tags.get(name) ?? tags.get(name.replace(/^(?:\[AI\]|AI)\s+/u, '')) ?? '';
}

export function unionSuffix(name: string, tag = unionTag(name)): string {
  return /^[A-Z]{4}$/.test(tag) ? ' [' + tag + ']' : '';
}
export function unionName(name: string, tag?: string) {
  return name + unionSuffix(name, tag);
}
