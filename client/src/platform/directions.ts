// A single timeline drives the transcript, live captions, facial animation and page audio.
import { dialogueTakes, type Take } from './dialogueTakes.ts';
type Hit = { id: Take; at: number; level: number };
type Part = { kind: 'speech' | 'name' | 'fx'; text: string; span: number; hits?: Hit[] };
export type Beat = Part & { start: number; seconds: number };
const dictionary = new Map<string, { label: string; hits: Hit[] }>();
function entry(label: string, names: string, id: Take, count = 1, interval = 0) {
  const hits = Array.from({ length: count }, (_item, i) => ({ id, at: i * interval, level: i ? 0.87 : 1 }));
  for (const name of names.split('|')) dictionary.set(name, { label, hits });
}
entry(
  'Radio static',
  'static|static noise|radio static|static burst|interference|radio interference|crackle',
  'static',
);
entry(
  'Lattice screeches',
  'lattice|lattice screech|lattice screeches|lattice screeching|lattice screaming|lattice scream',
  'lattice',
);
entry(
  'Human scream',
  'scream|screams|human scream|human screaming|human screams|screaming|man screaming|woman screaming',
  'scream',
);
entry('Screech', 'screech|screeching|screeches|distant screech|creature screech', 'screech');
entry('Hum', 'hum|humming|the hum|resonant hum', 'hum');
entry('Click', 'click|radio click', 'click');
entry('Two clicks', 'two clicks|2 clicks|double click|two radio clicks', 'click', 2, 0.21);
entry('Radio cuts out', 'radio cut|cut out|radio cuts out|comms cut|comms', 'comms');
entry('Breathing', 'breathing|heavy breathing|breath|breathes', 'breath');
entry('Footsteps', 'footsteps|steps|boots', 'step', 3, 0.36);
entry('Footstep', 'step|footstep', 'step');
entry('Knocking', 'knocking|knocks|pounding|banging on door', 'impact', 3, 0.32);
entry('Door slams', 'door slam|slam|door slams|impact|bang|knock', 'impact');
entry('Door opens', 'door|door opens|door opening', 'door');
entry('Door breaks', 'door breaks|door breaking|breach|door breach', 'breach');
entry('Breaking glass', 'glass|glass breaks|glass breaking|breaking glass', 'glass');
entry('Air vents', 'vent|vent opens|hiss', 'vent');
entry('Gunshot', 'shot|gunshot|gun shot|rifle shot', 'gun');
entry('Gunfire', 'shots|gunshots|gunfire|gun fire|rifle fire', 'gun', 3, 0.143);
entry('Ricochet', 'ricochet', 'ricochet');
entry('Explosion', 'explosion|explosions|blast|detonation', 'blast');
entry('Crash', 'crash|metal crash', 'crash');
entry('Alarm', 'alarm|alarms|siren', 'alarm');
entry('Rumbling', 'rumble|rumbling', 'rumble');
entry('Growling', 'growl|growling', 'growl');
entry('Husk', 'husk|husk growl|husk groan', 'husk');
entry('Skitterling', 'skitterling|skitterling cry|skitter', 'skitter');
entry('Cry of pain', 'pain|grunt|groan|grunts', 'hurt');
entry('Flyby', 'flyby|ship flyby|ship passes', 'flyby');
entry('Warp', 'warp|warp in', 'warp');
entry('Transmat', 'transmat|transmat activation', 'transmat');
entry('Radio', 'radio|radio chirp', 'radio');
const normal = (x: string) =>
  x
    .trim()
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[.!]+$/, '');
export function resolveFx(x: string): Part | null {
  const layers = normal(x).split(/\s*(?:\band\b|[+&,])\s*/);
  if (layers.length > 4) return null;
  const hits: Hit[] = [],
    names: string[] = [];
  for (const [i, key] of layers.entries()) {
    const effect = dictionary.get(key);
    if (!effect) return null;
    names.push(effect.label);
    for (const h of effect.hits) hits.push({ ...h, at: h.at + i * 0.18 });
  }
  const span = Math.max(...hits.map((h) => dialogueTakes[h.id].seconds + h.at));
  return { kind: 'fx', text: '[' + names.join(' · ') + ']', hits, span };
}
export const actorToken = /\{(?:call|player)\}/g;
export const cleanAlias = (value: string) =>
  value
    .trim()
    .replace(/[^\p{L}\p{N} _'-]/gu, '')
    .slice(0, 18)
    .trim()
    .replace(/^[-_' ]+$/, '') || 'Four';
export const resolveName = (t: string, alias: string) => t.replace(actorToken, () => cleanAlias(alias));
export const caption = (t: string, alias = 'Four') =>
  resolveName(t, alias)
    .replace(/\*([^*]*)\*/g, (_tag: string, key: string) => resolveFx(key)?.text ?? '')
    .replaceAll('*', '')
    .replace(/\s+/g, ' ')
    .trim();
export const isDirected = (t: string) => t.includes('*') || /\{(?:call|player)\}/.test(t);
export const nameTime = (name: string) => Math.min(1.8, 0.47 + 0.065 * name.length);
function parts(t: string, call: string) {
  const result: Part[] = [];
  for (const chunk of t.split(/(\*[^*]*\*|\{(?:call|player)\})/g)) {
    if (!chunk.trim()) continue;
    if (chunk.startsWith('*')) {
      const effect = resolveFx(chunk.slice(1, -1));
      if (effect) result.push(effect);
    } else if (chunk === '{call}' || chunk === '{player}') {
      const text = cleanAlias(call);
      result.push({ kind: 'name', text, span: nameTime(text) });
    } else if (/[\p{L}\p{N}]/u.test(chunk)) {
      result.push({ kind: 'speech', text: chunk.trim(), span: Math.max(0.23, chunk.trim().length / 16) });
    }
  }
  return result;
}
export function desired(t: string, call: string) {
  return parts(t, call).reduce((n, part) => n + part.span, 0) + 0.08;
}
export function spanFor(t: string, call: string, fixed: number, tag = false) {
  if (fixed && (!tag || !isDirected(t))) return fixed;
  return Math.min(12, Math.max(1.35, fixed, isDirected(t) ? desired(t, call) : caption(t, call).length * 0.063));
}
export function timeline(t: string, call: string, duration: number): Beat[] {
  const seq = parts(t, call);
  if (!seq.length || !Number.isFinite(duration) || duration <= 0) return [];
  const voice = seq.reduce((n, part) => n + (part.kind === 'speech' ? part.span : 0), 0);
  const rigid = seq.reduce((n, part) => n + (part.kind === 'speech' ? 0 : part.span), 0);
  // Preserve the natural length of clips whenever possible. A crowded line has
  // a hard deadline. Reserve time for actual words before fitting effects.
  const rscale = rigid
    ? Math.min(1, Math.max(duration * 0.56, duration - Math.min(voice * 0.46, duration * 0.44)) / rigid)
    : 1;
  const spoken = voice ? (duration - rigid * rscale) / voice : 0;
  let cursor = 0;
  return seq.map((part) => {
    const seconds = Math.max(0, part.span * (part.kind === 'speech' ? spoken : rscale));
    const start = cursor;
    cursor += seconds;
    return { ...part, start, seconds };
  });
}
export function captionAt(t: string, call: string, duration: number, time: number) {
  if (!t.includes('*')) return caption(t, call);
  const score = timeline(t, call, duration).filter((part) => part.kind === 'fx');
  const hit = score.find((b) => b.start <= time && time < b.start + b.seconds);
  if (hit) return hit.text;
  const segments = t.split(/(\*[^*]+\*)/g);
  let n = 0;
  for (const segment of segments) {
    if (segment.startsWith('*')) {
      n++;
      continue;
    }
    const last = score[n];
    if ((!last || time < last.start) && segment.trim()) return caption(segment, call);
  }
  return '';
}
