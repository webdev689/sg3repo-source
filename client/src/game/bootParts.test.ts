import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { mock, test } from 'node:test';

// Only what is begun, when, and what becomes of a failure are under test: each part stands in for its own loading.
const begun: string[] = [];
/** The part that fails, once. */
let fails = '';
const part = (name: string) => {
  begun.push(name);
  if (fails !== name) return Promise.resolve(name);
  fails = '';
  return Promise.reject(new Error(`${name} did not load`));
};
Object.assign(globalThis, { part, self: { fonts: new Set() } });
const stubs: Readonly<Record<string, string>> = {
  'elsewhere.ts': ['Arms', 'Crew', 'Hostiles', 'Raum']
    .map((name) => `export const ${name}={get ready(){return part('${name}')}};`)
    .join(''),
  'rescueCarry.ts': `export const loadRescueCarry=()=>part('carry')`,
  'wristArt.ts': `export const prepareWrist=()=>part('wrist')`,
  'mission/fetch.ts': `export const artPicture=(name)=>part(name)`,
  'rules/mission.ts': `export const loadMission=()=>part('rules')`,
  'fonts.ts': `export const loadedFaces=()=>part('fonts')`,
};
registerHooks({
  resolve(specifier, context, next) {
    const stub = Object.keys(stubs).find((end) => specifier.endsWith('/' + end));
    return stub
      ? { url: `data:text/javascript,${encodeURIComponent(stubs[stub]!)}`, shortCircuit: true }
      : next(specifier, context);
  },
});
const { bootParts, preload } = await import('./bootParts.ts');
const { fetchArt } = await import('../platform/fetchArt.ts');
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const ALL = ['rules', 'mission/title/poster', 'Crew', 'wrist', 'carry', 'Raum', 'Arms', 'Hostiles', 'fonts'];

test('what fails while the opening plays is no fault, and the start asks for it again', async () => {
  const unhandled: unknown[] = [];
  const heard = (reason: unknown) => unhandled.push(reason);
  process.on('unhandledRejection', heard);
  fails = 'rules';
  preload(true);
  assert.deepEqual(begun, ALL);
  await settle();
  assert.deepEqual(unhandled, []);
  begun.length = 0;
  const [rules, poster] = await bootParts();
  assert.deepEqual([rules, poster, begun], ['rules', 'mission/title/poster', ALL]);
  process.off('unhandledRejection', heard);
});

test('the parts are begun once, however often the film spares the link, and the start has them as they are', async () => {
  begun.length = 0;
  for (const comes of [true, false, true, false]) preload(comes);
  const asked = mock.method(globalThis, 'fetch', () => Promise.resolve(new Response('film')));
  const held = fetchArt('mission/crew/rig');
  await settle();
  assert.equal(asked.mock.callCount(), 0, 'nothing comes while the film wants the link');
  await bootParts();
  await held;
  assert.deepEqual(begun, []);
  assert.equal(asked.mock.callCount(), 1);
});
