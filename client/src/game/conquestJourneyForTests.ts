import { initial, Navigation } from './conquestInput.ts';
import type { ChartEvent } from './conquestPointer.ts';
import type { World } from './conquestTypes.ts';

function planet(id: string, system: string): World {
  return {
    id,
    system,
    name: id,
    kind: 'ocean',
    seed: 1,
    ring: false,
    regions:
      id === 'raum'
        ? []
        : ['cold-harbor', 'chain-ridge', 'south-cut'].map((name, index) => ({
            id: id + '/' + name,
            name,
            lon: index * 2,
            lat: 0,
          })),
  };
}

export function chart() {
  const worlds = [
    planet('raum', 'keel'),
    planet('nacre', 'vesper'),
    planet('tern', 'vesper'),
    planet('umbra', 'sable'),
  ];
  const systems = ['keel', 'vesper', 'sable'].map((id, index) => ({
    id,
    name: id,
    palette: index,
    sector: index === 2 ? 'pale-veil' : 'haven',
  }));
  const sectors = ['haven', 'pale-veil'].map((id) => ({ id, name: id }));
  const factions = ['crimson', 'jovian'].map((id) => ({ id, name: id, short: id, color: '#ffffff' }));
  const state = initial(
    { worlds, systems, sectors, factions },
    {
      hub: 'raum',
      sectors: sectors.map(({ id }, index) => ({
        id,
        centerDegrees: 180 * index,
        territories: (index ? ['umbra'] : ['nacre', 'tern']).map((worldId, slot) => ({
          worldId,
          band: 0,
          anchor: [slot * 30 - 15, 0.5],
          boundary: [
            [slot * 30 - 29, 0.3],
            [slot * 30 - 29, 0.7],
            [slot * 30 - 1, 0.7],
            [slot * 30 - 1, 0.3],
          ],
        })),
      })),
    },
  );
  const navigation = new Navigation(state);
  navigation.resume();
  navigation.activate('cell-nacre');
  const activate = (...ids: string[]) => ids.forEach((id) => navigation.activate(id));
  const input = (...events: ChartEvent[]) => navigation.input(events, () => 'cell-tern', 1280, 720);
  const keys = (...values: string[]) =>
    input(...values.map((key): ChartEvent => ({ kind: 'key', key, code: key, down: true, repeat: false })));
  const path = () => [state.level, state.sector.id, state.system.id, state.world.id, state.at?.id, state.modal];
  return { state, navigation, activate, input, keys, path };
}
