import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Frame } from './messages.ts';
import { fieldWorker } from './fieldWorker.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import { Hands } from './hands.ts';
import { fieldControls } from './fieldControls.ts';

// Feed the same pointer sequences a browser emits. Native mouse events carry the middle
// edges of a chord. Pointer events see only the first button down and last button up.
class Surface extends EventTarget {
  style = { translate: '' };
  textContent = '';
  value = '';
  hidden = true;
  private captures = new Set<number>();
  classList = { toggle() {} };
  private attributes = new Map<string, string>();
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
  getAttribute(name: string) {
    return this.attributes.get(name);
  }
  blur() {}
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 100, height: 100 };
  }
  setPointerCapture(id: number) {
    this.captures.add(id);
  }
  hasPointerCapture(id: number) {
    return this.captures.has(id);
  }
  hasAttribute() {
    return this.hidden;
  }
  toggleAttribute(_: string, on: boolean) {
    this.hidden = on;
  }
  send(type: string, fields: object = {}) {
    const evt = Object.assign(new Event(type, { cancelable: true }), fields);
    this.dispatchEvent(evt);
    return evt;
  }
}

function field() {
  const page = new Surface();
  const nodes = new Map<string, Surface>();
  const node = (id: string) => {
    if (!nodes.has(id)) nodes.set(id, new Surface());
    return nodes.get(id)!;
  };
  const render = node('render'),
    pad = node('pad');
  const document = Object.assign(new Surface(), { getElementById: node });
  Object.assign(globalThis, {
    addEventListener: page.addEventListener.bind(page),
    innerWidth: 100,
    innerHeight: 100,
    document,
    HTMLInputElement: class {},
    HTMLSelectElement: class {},
  });
  let fires = 0,
    turns = 0,
    free = false;
  const control = (el: Surface) => el as unknown as HTMLElement;
  const hands: Hands = new Hands(control(render), control(pad), control(node('stick')), {
    tapped() {
      fires++;
    },
    moved() {
      if (!free) hands.release();
      free = true;
    },
    turned() {
      turns++;
    },
    key() {},
  });
  const view = fieldControls(hands, () => {
    fires++;
  });
  view.reset(true);
  return { page, render, pad, hands, node, view, counts: () => [fires, turns] };
}
const press = { clientX: 50, clientY: 50, pointerId: 1, button: 0, buttons: 1, pointerType: 'mouse' };

test('taking control from a rail keeps the first key or stick movement', () => {
  const { page, hands } = field();
  page.send('keydown', { key: 'w' });
  assert.equal(hands.motion(0.016).z, 1);
  const touch = field();
  touch.pad.send('pointerdown', { ...press, clientY: 14 });
  assert.equal(touch.hands.motion(0.016).z, 1);
});

test('losing capture or focus cannot leave the stick held or turn a stale release into a shot', () => {
  const { page, pad, hands, render, counts } = field();
  pad.send('pointerdown', { ...press, clientX: 86 });
  pad.send('pointermove', { ...press, clientX: 86 });
  pad.send('pointerup', { ...press, pointerId: 2 });
  assert.equal(hands.motion(0.016).x, 1);
  pad.send('lostpointercapture', press);
  assert.equal(hands.motion(0.016).x, 0);
  render.send('pointerdown', press);
  page.send('blur');
  render.send('pointerup', press);
  assert.deepEqual(counts(), [0, 0]);
  render.send('pointerdown', press);
  render.send('pointerup', press);
  assert.deepEqual(counts(), [1, 0]);
});

test('right drag turns in sights, a left press fires once and releasing aim first lowers the rifle', () => {
  const { page, render, counts, node } = field();
  const right = { ...press, button: 2, buttons: 2 };
  render.send('pointerdown', right);
  render.send('mousedown', right);
  render.send('pointermove', { ...right, clientX: 64 });
  assert.deepEqual(counts(), [0, 1]);
  assert.equal(node('aim').getAttribute('aria-pressed'), 'true');
  render.send('mousedown', { ...press, buttons: 3 });
  page.send('mouseup', { ...right, buttons: 1 });
  assert.equal(node('aim').getAttribute('aria-pressed'), 'false');
  render.send('pointerup', { ...press, buttons: 0 });
  assert.deepEqual(counts(), [1, 1]);
});

test('a map pause drops held aim and changing light, weather, scale or view cancels a benchmark', () => {
  const { render, view, node } = field();
  render.send('pointerdown', { ...press, button: 2, buttons: 2 });
  view.pause();
  assert.equal(node('aim').getAttribute('aria-pressed'), 'false');
  for (const id of ['hour', 'resolution', 'weather', 'view']) {
    node('record').send('click');
    assert.equal(node('record').textContent, 'Stop test');
    if (id === 'view') view.reset(true);
    else node(id).send('change');
    assert.equal(node('record').textContent, 'Benchmark', id);
    assert.ok(node('result').hidden);
  }
});

test('a cancelled hold ends on the correct pointer, including aim, sprint and the handbrake', () => {
  const { render, node, hands, view } = field();
  render.send('pointerdown', { ...press, button: 2, buttons: 2 });
  render.send('lostpointercapture', press);
  assert.equal(node('aim').getAttribute('aria-pressed'), 'false');
  view.key('x');
  render.send('lostpointercapture', { ...press, pointerType: 'touch' });
  assert.equal(node('aim').getAttribute('aria-pressed'), 'true');
  for (const [id, held] of [
    ['run', 'sprint'],
    ['brake', 'brake'],
  ] as const) {
    node(id).send('pointerdown', press);
    node(id).send('pointerup', { ...press, pointerId: 2 });
    assert.ok(hands.motion(0.016)[held]);
    node(id).send('pointercancel', press);
    assert.equal(hands.motion(0.016)[held], false);
  }
});

test('pausing on the map keeps the occupied seat and chase camera until the driver exits', () => {
  const { view, node, hands } = field();
  const eye = { x: 1, y: 3, z: 4, yaw: 0, pitch: -0.2 };
  const region = { land: { runoff: {} }, landmarks: [], detail: {} } as unknown as Region;
  const frame = (driving: boolean) =>
    ({
      epoch: 1,
      cam: eye,
      elapsed: 10,
      motion: { driving, speed: 0, gear: 1, stamina: 0.9, mode: 'ground' },
    }) as unknown as Frame;
  view.request(0.016, eye, region);
  view.received(frame(true), eye);
  assert.equal(node('vehicle').textContent, 'Exit');
  view.key('v');
  hands.action('recover');
  view.pause();
  hands.release();
  assert.equal(view.armed(), false);
  assert.equal(node('onFoot').hidden, true);
  const request = view.request(0.016, eye, region);
  assert.equal(request.cockpit, false);
  assert.deepEqual(request.motion?.actions, []);
  view.received(frame(false), eye);
  assert.ok(view.armed());
  assert.equal(node('onFoot').hidden, false);
});

test('the current terrain is sent once per worker, including a retry on the same world', () => {
  const { view } = field();
  const region = { land: { runoff: {} }, landmarks: [], detail: {} } as unknown as Region;
  assert.ok(view.request(0, undefined, region).survey);
  assert.equal(view.request(0, undefined, region).survey, undefined);
  view.resend();
  assert.ok(view.request(0, undefined, region).survey);
  assert.equal(view.request(0, undefined, region).survey, undefined);
});

test('review presets apply the sight or cabin only after the map has released its controls', () => {
  const { view, hands } = field();
  const region = { land: { runoff: {} }, landmarks: [], detail: {} } as unknown as Region;
  view.key('k');
  view.pause();
  hands.release();
  view.preset(true, false);
  const aim = view.request(0, undefined, region);
  assert.equal(aim.aim, true);
  assert.equal(aim.gun, true);
  view.pause();
  hands.release();
  view.preset(false, true);
  const cab = view.request(0, undefined, region);
  assert.equal(cab.aim, false);
  assert.equal(cab.cockpit, true);
  assert.deepEqual(cab.motion?.actions, ['vehicle']);
  assert.deepEqual(view.request(0, undefined, region).motion?.actions, []);
});

test('the page owns its pictures and input canvas across refused workers, device loss and a retry', (t) => {
  const cleanup: (() => void)[] = [];
  function replace(name: string, value: unknown) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    cleanup.push(() => {
      if (before) Object.defineProperty(globalThis, name, before);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  t.after(() => cleanup.reverse().forEach((undo) => undo()));
  const nodes = new Map<string, Layer>();
  class Layer {
    id = '';
    style = {};
    setAttribute() {}
    after(layer: Layer) {
      nodes.set(layer.id, layer);
    }
    remove() {
      nodes.delete(this.id);
    }
    transferControlToOffscreen() {
      return {};
    }
  }
  const used: string[] = [],
    released: string[] = [];
  t.mock.method(URL, 'createObjectURL', () => 'blob:test-' + used.length);
  t.mock.method(URL, 'revokeObjectURL', (url: string) => released.push(url));
  const sent: Record<string, unknown>[] = [];
  const workers: Stub[] = [];
  let deny = true;
  class Stub {
    onmessage?: (packet: { data: object }) => void;
    terminated = false;
    constructor(url: string) {
      used.push(url);
      if (deny) throw new Error('Blocked');
      workers.push(this);
    }
    postMessage(packet: Record<string, unknown>) {
      sent.push(packet);
    }
    terminate() {
      this.terminated = true;
    }
  }
  replace('Worker', Stub);
  replace('document', { createElement: () => new Layer(), getElementById: (id: string) => nodes.get(id) });
  replace('navigator', {});
  const refused: boolean[] = [];
  let ready = 0;
  const render = new Layer() as unknown as HTMLCanvasElement;
  const start = fieldWorker(
    render,
    {
      pictures: { one: 'photo' },
      grip: 'grip',
      mission: 'module',
      panther: '',
      armour: '',
      cabin: '',
      crew: '',
      speed: '',
      firearms: '',
      herbarium: '',
      trees: '',
      understory: '',
      study: false,
      convoy: '',
    },
    'worker',
    () => ready++,
    () => assert.fail(),
    (_reason, retry) => refused.push(retry),
  );
  start.start();
  assert.deepEqual(refused, [false]);
  assert.deepEqual(used, []);
  replace('navigator', { gpu: {} });
  start.start();
  assert.deepEqual(refused, [false, true]);
  assert.deepEqual(released, used);
  deny = false;
  start.retry();
  start.start();
  assert.equal(sent.length, 1);
  assert.equal('pictures' in sent[0]!, false);
  assert.equal(sent[0]!.grip, 'grip');
  assert.equal(sent[0]!.mission, 'module');
  const first = workers[0]!;
  const original = nodes.get('surface');
  assert.ok(original && nodes.has('arms'));
  assert.equal(released.length, 1);
  first.onmessage!({ data: { type: 'ready' } });
  assert.equal(ready, 1);
  assert.deepEqual(released, used);
  first.onmessage!({ data: { type: 'error', why: 'Device lost' } });
  assert.ok(first.terminated);
  assert.equal(nodes.size, 0);
  start.retry();
  assert.notEqual(original, nodes.get('surface'));
  first.onmessage!({ data: { type: 'ready' } });
  assert.equal(ready, 1);
  workers[1]!.onmessage!({ data: { type: 'ready' } });
  assert.equal(ready, 2);
  assert.deepEqual(released, used);
});
