// A single range fetch per equipped R5 view. Never inflate the entire locker.
import { ART, artAt } from '../../platform/art.ts';
import { retryMs } from '../fetch.ts';
import { combatBank, type FieldAtlas } from './fieldAtlas.ts';

const name = 'mission/crew/armory';
const prefix = 2048;
export const actions = [
  'Ready',
  'Hip',
  'ADS',
  'Raise',
  'HipToAim',
  'Fire',
  'AimFire',
  'Sprint',
  'Reload',
  'HipLower',
] as const;
export type ActorClip = (typeof actions)[number];
export type ActorBank = FieldAtlas<string, ActorClip>;
interface Span {
  start: number;
  length: number;
}

export function actorIndex(bytes: ArrayBuffer, size: number) {
  const directory = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, number>;
  const entries = new Map<string, Span>();
  let start = prefix;
  for (const [key, length] of Object.entries(directory)) {
    if (!Number.isSafeInteger(length) || length <= 0 || start + length > size) throw Error('Invalid soldier clip size');
    entries.set(key, { start, length });
    start += length;
  }
  if (start !== size || entries.size !== 56) throw Error('Incomplete R5 actor bank');
  return entries;
}

async function slice({ start, length }: Span) {
  const end = start + length;
  const response = await fetch(artAt(name), { headers: { Range: 'bytes=' + start + '-' + (end - 1) } });
  if (!response.ok) throw Error('Could not load Armory actor: ' + response.status);
  // Local packaging may serve a complete file even on a range request.
  const bytes = await response.blob();
  const part = response.status === 206 ? bytes : bytes.slice(start, end);
  if (part.size !== length) throw Error('Truncated R5 actor data');
  return part;
}

let index: Map<string, Span> | undefined;
export async function loadActorIndex() {
  const header = await slice({ start: 0, length: prefix });
  index = actorIndex(await header.arrayBuffer(), ART[name][2]);
}

export async function decodeActor(key: string, part: Blob) {
  const stream = part.stream().pipeThrough(new DecompressionStream('deflate'));
  return combatBank(await new Response(stream).arrayBuffer(), [key], actions);
}

// Serialize requests to bound working memory when a player cycles through
// variants quickly. The most recent selection always wins. One that fails is
// asked for again after a pause, the usual combat pose drawn until it loads.
let selected = '',
  loading = false,
  retryAt = 0;
let active: { key: string; atlas: ActorBank } | undefined;

async function decodeSelection() {
  loading = true;
  try {
    while (selected !== active?.key) {
      const key = selected;
      const span = index?.get(key);
      if (!span) throw Error('Unknown R5 actor ' + key);
      const part = await slice(span);
      if (key !== selected) continue;
      active = { key, atlas: await decodeActor(key, part) };
    }
  } finally {
    loading = false;
  }
}

export function actorBank(key: string) {
  selected = key;
  if (active?.key === key) return active.atlas;
  if (index && !loading && performance.now() >= retryAt)
    void decodeSelection().catch((cause: unknown) => {
      retryAt = performance.now() + retryMs;
      console.warn('Could not load ' + key + ' actor:', cause);
    });
  return undefined;
}
