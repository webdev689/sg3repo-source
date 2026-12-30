// A counter or workbench has at most one selected weapon. Decode its original
// profile once. If the art cannot be loaded the original tin or static fit stays.
import { isMovingSkin, type Foundry, type WeaponSkin } from '../../../shared/armory.ts';
import { itemName } from '../../../shared/crew/cargo.ts';
import { metalColour } from '../platform/weaponEnamel.ts';
import { finishStep } from '../platform/weaponMotion.ts';
import type { Catalog } from './fieldArmory.ts';

export async function paintFinish(
  targets: HTMLElement[],
  data: string,
  skin: WeaponSkin | undefined,
  label: string,
  current: () => boolean = () => true,
) {
  if (!data || !targets.some((node) => node.isConnected)) return false;
  const image = new Image();
  image.src = 'data:image/png;base64,' + data;
  await image.decode();
  if (!current() || !targets.some((node) => node.isConnected)) return false;
  const w = image.naturalWidth,
    h = image.naturalHeight;
  const work = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  if (!work) return false;
  work.drawImage(image, 0, 0);
  const frame = work.getImageData(0, 0, w, h);
  const pixels = new Uint32Array(frame.data.buffer);
  const raw = pixels.slice();
  const moving = isMovingSkin(skin);
  const affected: number[] = [];
  // Collect keyed metal just once. Glass, vents, transparent edges and gaps
  // stay on the original surface, even for a moving finish.
  for (let i = 0; i < raw.length; i++) {
    const base = metalColour(raw[i]!);
    pixels[i] = base;
    if (skin && base !== raw[i]) affected.push(i);
  }
  const surfaces = targets.flatMap((node) => {
    if (!node.isConnected) return [];
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.className = 'mkGun';
    canvas.setAttribute('aria-label', label + ' · ' + (skin ? itemName(skin) : 'Standard finish'));
    const context = canvas.getContext('2d');
    if (!context) return [];
    node.replaceWith(canvas);
    return [context];
  });
  if (!surfaces.length) return false;
  const system = matchMedia('(prefers-reduced-motion: reduce)');
  let last = -1;
  const draw = () => {
    const first = surfaces.find((ctx) => ctx.canvas.isConnected);
    if (!first) return;
    const paused =
      document.hidden ||
      surfaces.every(({ canvas }) => !canvas.isConnected || canvas.closest('dialog:not([open]),[inert]'));
    const steady = !moving || system.matches || !!first.canvas.closest('[data-steady],[data-reduced-motion]');
    const step = finishStep(performance.now() / 1000, steady);
    if (last === -1 || (!paused && last !== step)) {
      last = step;
      if (skin) for (const i of affected) pixels[i] = metalColour(raw[i]!, skin, i % w, Math.floor(i / w), step);
      for (const context of surfaces) if (context.canvas.isConnected) context.putImageData(frame, 0, 0);
    }
    if (moving) window.setTimeout(draw, steady || paused ? 300 : 100);
  };
  draw();
  return true;
}

export const sampleControls = `<div class="mkSamples" hidden>
 <div><button type="button" aria-label="Previous weapon">‹</button>
 <span aria-live="polite"><small></small><b></b></span>
 <button type="button" aria-label="Next weapon">›</button></div>
 <button type="button" aria-pressed="false">Show standard finish</button>
 </div>`;

/** Begin with the pledged carbine. Selection is visual only, never a change to the offer or roster. */
export async function sampleFinish(bays: HTMLElement[], book: Catalog, maker: Foundry, skin: WeaponSkin) {
  const models = Object.entries(book.founders).flatMap(([foundry, brand]) =>
    brand.arms.flatMap((name, index) => {
      const data = book.fits?.[name + '/000'];
      return data ? [{ foundry, name, data, family: book.types[index * 2]!.family }] : [];
    }),
  );
  if (!models.length) return;
  const mirror = bays.find((bay) => bay.closest('dialog'));
  const controls = mirror?.closest('dialog')?.querySelector<HTMLElement>('.mkSamples');
  const start = Math.max(
    0,
    models.findIndex((model) => model.foundry === maker),
  );
  const initial = models[start]!;
  const tins = bays.flatMap((bay) => [...bay.querySelectorAll<HTMLElement>('.mkCargo')]);
  if (!(await paintFinish(tins, initial.data, skin, initial.name)) || !controls || !mirror) return;
  const [back, next, compare] = controls.querySelectorAll<HTMLButtonElement>('button');
  const label = controls.querySelector('b')!;
  const caption = controls.querySelector('small')!;
  let selected = start,
    standard = false,
    serial = 0;
  function describe(index: number, bare: boolean) {
    const model = models[index]!;
    label.textContent = model.name;
    caption.textContent = model.foundry + ' / ' + model.family;
    compare!.setAttribute('aria-pressed', String(bare));
    compare!.textContent = bare ? 'Show ' + itemName(skin) : 'Show standard finish';
  }
  const change = (delta: number) => {
    const revision = ++serial;
    selected = (selected + delta + models.length) % models.length;
    if (!delta) standard = !standard;
    const model = models[selected]!;
    const target = mirror.querySelector<HTMLElement>('canvas.mkGun')!;
    const current = () => revision === serial && controls.isConnected;
    void paintFinish([target], model.data, standard ? undefined : skin, model.name, current)
      .then((done) => {
        if (done && current()) describe(selected, standard);
      })
      .catch(() => {
        if (current()) caption.textContent = 'Preview unavailable';
      });
  };
  describe(start, false);
  back!.onclick = () => change(-1);
  next!.onclick = () => change(1);
  compare!.onclick = () => change(0);
  controls.hidden = false;
}
