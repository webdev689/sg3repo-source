import { Bytes } from '../../client/src/mission/operations/missionGround.ts';
import { missionFrom, type Mission } from '../../client/src/rules/mission.ts';

const floor = 30;
const seed = 1847;
const brought = ['mastiff', 'supply', 'artillery', 'boost'];

// Breakable bays. Positions are centres and sizes are full lengths in metres.
// In state.land.parts, absent means intact and a record with hp === 0 means destroyed.
export const targets = ([
  [1.45, 5, 2.9, 3.8, 2.1],
  [-10, 16, 2.8, 2.3, 2.35],
  [11, 14, 3.1, 3.35, 2.3],
  [-14, -1, 2.8, 4.1, 2.5],
  [14, -4, 2.8, 3.5, 2.5],
  [-8, -11, 2.9, 2.2, 2.4],
  [7, -13, 2.5, 2.25, 2.1],
  [-2, -19, 3.1, 4.2, 2.5],
  [-14, -20, 3.1, 3.8, 2.5],
  [14, -20, 3.1, 3.8, 2.5],
] as const).map(([x, z, w, h, d], id) => ({ id, x, y: floor + h / 2, z, w, h, d }));

function range(withBays: boolean) {
  const width = 41, depth = 82;
  const land = new Bytes().whole(2).metres(-20, -27, 1).whole(width, depth);
  for (let i = 0; i < width * depth; i++) land.centimetres(floor);
  for (let i = 0; i < width * depth; i++) land.byte(2); // Paved.
  land.whole(4);
  for (const [bearing, reach] of [[0, 25], [Math.PI / 2, 19], [Math.PI, 52], [-Math.PI / 2, 19]] as const) {
    land.turn(bearing).metres(reach);
  }
  if (!withBays) return land.whole(0, 0).done();
  land.whole(targets.length);
  for (const { x, y, z, w, h, d } of targets) land.whole(1).metres(x, y, z, w, h, d).turn(0);
  return land.whole(0).done();
}

export function drill(module: WebAssembly.Module, withBays = true, rank=1): Mission {
  const mission = missionFrom(module);
  const ordnance = Object.fromEntries(brought.map(id => [id, rank]));
  mission.make({
    version: 3, alias: 'Kestrel', save: 'orbit', starter: 'Crimson', cleared: true,
    armory: { foundry: 'Crimson', variant: 0, sight: 0 },
    intro: { seed, vessel: 'Iron Vow', livery: 0, commander: true, rack: 0, modules: 63, ordnance, brought },
  }, { assist: false, story: false, steady: false }, seed);

  // Untimed sortie with no camps. The whole field is under 100 m across,
  // inside the minimum patrol spawn distance, with the carry job left idle.
  const orders = new Bytes().whole(2, seed, 60, 0).metres(0, 40).turn(0).metres(16, 47)
    .whole(0, 1, 2).metres(-15, 45, 12, 45).whole(0, 0);
  mission.deploy(range(withBays), orders.done());

  // Play the recorded call, walk to the hatch and hold Interact at 60 Hz.
  mission.tick({ look: [0, -0.53] });
  mission.tick({ acts: [{ call: 'mastiff' }] });
  mission.tick({ acts: ['ordnance'] });
  for (let i = 0; i < 330; i++) {
    mission.tick({ z: i >= 153 && i < 238 ? 1 : 0, interact: i >= 248 && i < 324 });
  }
  for (let i = 0; i < 45; i++) mission.tick({ look: [0, -0.145] });
  mission.events();
  if (!mission.state()?.ride) throw new Error('Mastiff boarding failed');
  return mission;
}
