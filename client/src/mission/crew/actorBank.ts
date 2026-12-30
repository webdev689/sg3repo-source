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
  if (start !== size || entries.size !== 55) throw Error('Incomplete R5 actor bank');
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
let opening: Promise<void> | undefined;
export function loadActorIndex() {
  return (opening ??= slice({ start: 0, length: prefix })
    .then(async (header) => {
      index = actorIndex(await header.arrayBuffer(), ART[name][2]);
    })
    .catch((error: unknown) => {
      opening = undefined;
      throw error;
    }));
}

export async function decodeActor(key: string, part: Blob) {
  const stream = part.stream().pipeThrough(new DecompressionStream('deflate'));
  return combatBank(await new Response(stream).arrayBuffer(), [key], actions);
}

/** The views kept, a squad's: the one drawn longest ago makes room for another. */
const most = 4;
const kept = new Map<string, ActorBank>();
// One request at a time bounds working memory. A view that fails is asked for again after a pause, the usual combat
// pose drawn until it loads.
let loading = false,
  retryAt = 0;

async function decode(key: string) {
  loading = true;
  try {
    const span = index?.get(key);
    if (!span) throw Error('Unknown R5 actor ' + key);
    const atlas = await decodeActor(key, await slice(span));
    if (kept.size >= most) kept.delete(kept.keys().next().value!);
    kept.set(key, atlas);
  } finally {
    loading = false;
  }
}

export function actorBank(key: string) {
  const atlas = kept.get(key);
  if (atlas) {
    kept.delete(key);
    kept.set(key, atlas);
    return atlas;
  }
  if (index && !loading && performance.now() >= retryAt)
    void decode(key).catch((cause: unknown) => {
      retryAt = performance.now() + retryMs;
      console.warn('Could not load ' + key + ' actor:', cause);
    });
  return undefined;
}
