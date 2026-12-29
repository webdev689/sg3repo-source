// Inspect the exact game crops, even when a device only supports the chart. The viewer fits each silhouette
// independently. Only the tall species have a fixed reference height, the low layer varies with the soil.
import { species } from '../../client/src/mission/field/kit.ts';
import { aspects } from '../../client/src/mission/field/understory.ts';
import { columns, crownBreadth, crownCell, leafCell } from '../../client/src/mission/render/foliage.ts';
import type { Assets } from './messages.ts';

type Crop = {
  title: string;
  source: HTMLImageElement;
  rect: readonly [number, number, number, number];
  ratio: number;
  note: string;
};

function paint(target: HTMLCanvasElement, item: Crop) {
  const pen = target.getContext('2d')!;
  const { width, height } = target;
  const h = Math.min(height * 0.87, (width * 0.9) / item.ratio),
    w = item.ratio * h;
  pen.clearRect(0, 0, width, height);
  pen.imageSmoothingEnabled = false;
  pen.drawImage(item.source, ...item.rect, (width - w) / 2, height * 0.94 - h, w, h);
}

export async function herbarium(panel: HTMLDetailsElement, assets: Assets) {
  const sheet = async (bytes: string) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + bytes;
    await image.decode();
    return image;
  };
  const [tall, low, trees] = await Promise.all([
    sheet(assets.herbarium),
    sheet(assets.understory),
    sheet(assets.trees),
  ]);
  const modal = document.querySelector<HTMLDialogElement>('#specimen')!;
  const crops: Crop[] = [];
  let active = 0;
  function select(index: number) {
    active = (index + crops.length) % crops.length;
    const crop = crops[active]!;
    paint(modal.querySelector('canvas')!, crop);
    modal.querySelector('h2')!.textContent = crop.title;
    modal.querySelector('p')!.textContent = crop.note;
    modal.querySelector('small')!.textContent = String(active + 1).padStart(2, '0') + ' / ' + crops.length;
  }
  modal.querySelector('#priorPlant')!.addEventListener('click', () => select(active - 1));
  modal.querySelector('#nextPlant')!.addEventListener('click', () => select(active + 1));
  modal.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      select(active + (event.key === 'ArrowLeft' ? -1 : 1));
    }
  });
  for (const [row, label] of ['Living', 'Ash', 'Axis', 'Frost'].entries()) {
    const name = document.createElement('small'),
      bed = document.createElement('div');
    name.className = 'meta';
    name.textContent = label;
    bed.className = 'specimens';
    const add = (crop: Crop) => {
      const index = crops.push(crop) - 1;
      const button = document.createElement('button'),
        icon = document.createElement('canvas');
      button.title = button.ariaLabel = crop.title;
      icon.width = icon.height = 160;
      paint(icon, crop);
      button.append(icon);
      button.addEventListener('click', () => {
        select(index);
        modal.showModal();
      });
      bed.append(button);
    };
    for (let col = 0; col < columns; col++) {
      const original = species[row * columns + col];
      if (!original) continue;
      const { rect, meters } = original;
      if (col === 0) {
        for (let slot = 0; slot < columns; slot++)
          add({
            source: trees,
            rect: crownCell(row * columns + slot),
            ratio: (rect[2] / rect[3]) * (row === 0 ? crownBreadth[slot]! : 1),
            title: label + ' arch tree ' + (slot + 1),
            note: meters + ' m reference height',
          });
        continue;
      }
      const title = ['arch tree', 'lantern reed', 'bracken', 'sedge'][col];
      add({
        source: tall,
        rect,
        ratio: rect[2] / rect[3],
        title: label + ' ' + title,
        note: meters + ' m reference height',
      });
    }
    for (const bank of [0, 1]) {
      const forms = bank
        ? ['short grass', 'split stem', 'swept grass', 'thorn branch']
        : ['grass tuft', 'seed head', 'rosette', 'frond'];
      for (const [col, form] of forms.entries()) {
        const index = (bank * 4 + row) * columns + col;
        add({
          source: low,
          rect: leafCell(index),
          ratio: aspects[index]!,
          title: label + ' ' + form,
          note: 'Ground cover · Height varies by terrain',
        });
      }
    }
    panel.append(name, bed);
  }
  panel.hidden = false;
}
