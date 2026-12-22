// The unidentified officer is lit from behind. Use the actual kit as a mask and keep
// the result separate from the shared actor and portrait caches, including on WebKit.
import { portrait } from './head.ts';
import { commander } from './look.ts';
import { canvas } from './pen.ts';

export function silhouette(source: OffscreenCanvas, radio = false) {
  const { width, height } = source;
  const shape = canvas(width, height);
  const cut = shape.getContext('2d')!;
  cut.drawImage(source, 0, 0);
  cut.globalCompositeOperation = 'source-in';
  cut.fillStyle = radio ? '#8ededa' : '#74b6bb';
  cut.fillRect(0, 0, width, height);

  const lit = canvas(width, height);
  const pen = lit.getContext('2d')!;
  if (radio) {
    const halo = pen.createRadialGradient(29, 23, 7, 29, 23, 35);
    halo.addColorStop(0, '#5ab0b9');
    halo.addColorStop(1, '#10212d');
    pen.fillStyle = halo;
    pen.fillRect(0, 0, width, height);
    pen.fillStyle = '#07111c38';
    for (let i = 0; i < height; i += 3) pen.fillRect(0, i, width, 1);
  }
  pen.globalAlpha = radio ? 1 : 0.58;
  pen.drawImage(shape, -1, -1);
  pen.globalAlpha = radio ? 0.4 : 0.23;
  pen.drawImage(shape, 1, 0);
  pen.globalAlpha = 1;
  const shade = cut.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, '#192e3d');
  shade.addColorStop(0.55, '#0a1420');
  shade.addColorStop(1, '#040912');
  cut.fillStyle = shade;
  cut.fillRect(0, 0, width, height);
  pen.drawImage(shape, 0, 0);
  if (!radio) {
    // Catch light on the officer's jacket, above the hands. No skin or hair
    // from a default or unfinished look should show before the editor opens.
    pen.globalAlpha = 0.23;
    pen.drawImage(source, 0, 27, width, 12, 0, 27, width, 12);
  }
  return lit;
}

let channel: OffscreenCanvas | undefined;
export function anonymous() {
  return (channel ??= silhouette(portrait(commander, 0, true, 0), true));
}
