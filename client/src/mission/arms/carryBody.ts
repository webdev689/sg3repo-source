// Passenger-only pass of the same paired kit used in rescueCarry. The wrists
// are projected by the source rig before its draw queue is depth sorted.
import { canvas } from '../crew/pen.ts';
import { artPicture, artTable } from '../fetch.ts';
import { clamp } from '../scene/shared.ts';

export const floor = { width: 96, height: 71, centre: 48, foot: 71, unit: 1.85 / 60 };
export const pickupFrame = (age: number, lower: boolean) =>
  lower ? 31 - Math.floor(31 * clamp((age - 0.28) / 1.54)) : Math.floor(31 * clamp((age - 0.06) / 1.68));
export const loadedStep = (bob: number) => Math.floor(bob / (2.35 * 3 * floor.unit)) % 12;

export type Wrist = readonly [number, number];
export type Contacts = readonly [Wrist, Wrist];
const prone: OffscreenCanvas[] = [];
export let cradle: { page: ImageBitmap; shade: OffscreenCanvas; palms: ImageBitmap; contacts: Contacts[] };

export async function loadCradle() {
  const [page, palms, contacts] = await Promise.all([
    artPicture('mission/crew/cradle'),
    artPicture('mission/arms/palms'),
    artTable<Contacts[]>('mission/crew/wrists'),
  ]);
  if (
    page.width !== 2304 ||
    page.height !== 1440 ||
    palms.width !== 256 ||
    palms.height !== 756 ||
    contacts.length !== 45
  )
    throw Error('Incomplete cradle sprites');
  for (const [i, cell] of [0, 45].entries()) {
    const sheet = canvas(3 * floor.width, 3 * floor.height);
    sheet.getContext('2d')!.drawImage(page, 288 * (cell % 8), 240 * Math.floor(cell / 8), 288, 213, 0, 0, 288, 213);
    prone[i] = sheet;
  }
  const shade = canvas(page.width, page.height);
  const dark = shade.getContext('2d')!;
  dark.drawImage(page, 0, 0);
  dark.globalCompositeOperation = 'source-in';
  dark.fillStyle = '#181210';
  dark.fillRect(0, 0, shade.width, shade.height);
  cradle = { page, shade, palms, contacts };
}

export function floorBody(breath: boolean) {
  return prone[+breath]!;
}
