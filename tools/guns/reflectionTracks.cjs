// node tools/guns/reflectionTracks.cjs <firearms.json> > client/src/mission/arms/reflectionTracks.ts
// The two points on each shoulder are painted in the ready camera. Recover
// their depths from the left face, then use the original kit poses and clock
// for every other exposure. No alignment by tile bounds or by hand position.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const view = require('./kit/view.js');
const { READY } = require('./kit/poses.js');
const { stand, seen, CX, CY, F } = view;
const sandbox = vm.createContext({ ...view });
for (const file of ['finish', 'skin', 'kit', 'stack', 'live'])
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'page/src', file + '.js'), 'utf8'), sandbox);
const wrist = vm.runInContext('carmineProfile', sandbox);

// Native camera units. Far and near ends, half-width in fine samples, and
// the distance of the left face from the barrel axis in millimetres.
const marks = {
  Furrow: [114.5, 77.5, 129, 96, 8, 20],
  Thresher: [116, 84, 128, 96, 6, 23],
  Solstice: [111, 70, 128.5, 92, 5, 19],
  Sickle: [112, 75, 126, 94, 7, 23],
  Equinox: [116, 63, 131, 68.5, 3, 16],
  Claret: [108.5, 69, 124.5, 86.5, 4, 19],
  Sanguine: [115, 85, 128.5, 101, 5, 25],
  Rouge: [110, 69, 132, 90, 5, 19],
  Insurgent: [109, 71, 123, 89, 5, 21],
  Carmine: [117, 62, 130, 67.5, 3, 17],
  Sentry: [115.5, 81, 130, 96, 5, 18],
  Barrage: [110, 73, 127, 87.5, 5, 22],
  Longwatch: [111, 78, 126, 96, 5, 19],
  Breacher: [113, 81, 130, 96, 4, 21],
  Marshal: [119, 63, 132, 68, 3, 16],
  Horizon: [114, 73, 133, 96, 4, 21],
  Firmament: [109, 69, 124, 85, 6, 22],
  Oracle: [112, 75, 124, 87, 4, 19],
  Warden: [111, 74, 127, 96, 5, 21],
  Undertow: [116, 65, 134, 72, 4, 16],
};
function project(name, gun) {
  const id = name === 'Sentry' ? 'm16' : name.toLowerCase();
  const model = require('./guns/' + id + '/gun.js');
  const [u, v, x, y, r, edge] = marks[name];
  const ref = stand(model.ready || READY);
  const points = [
    [u, v],
    [x, y],
  ];
  const object = points.map(([a, b]) => {
    const z = ((ref.T[0] - edge / 1000) * F) / (a - CX);
    const cam = [((a - CX) * z) / F, ((CY - b) * z) / F, z].map((c, i) => c - ref.T[i]);
    return cam.map((_, i) => cam.reduce((s, t, j) => s + t * ref.R[j][i], 0));
  });
  const pack = (pts) => pts.flat().map((n) => Math.round(n * 2));
  const layer = gun.views[0];
  const poses = [];
  const { moves } = model;
  for (const clock of layer.reload)
    for (const [tick, slot] of clock.cells.entries()) {
      const count = clock.cells.length;
      const n =
        moves.vents && count === 23 && tick === 5 ? 6 : Math.round((tick * (moves.reload.length - 1)) / (count - 1));
      const at = stand(moves.poses[moves.reload[n][0]]);
      const track = pack(object.map((p) => seen(at, p).slice(0, 2)));
      if (poses[slot] && poses[slot].join() !== track.join()) throw Error('Pose conflict ' + name + ' ' + slot);
      poses[slot] = track;
    }
  if (poses.length !== layer.poses.length || Array.from(poses).some((p) => !p)) throw Error('Missing poses ' + name);
  const fire = layer.turns
    ? wrist(ref, model.tips.Basic, id).arcs[0].map(({ a, b, x, y, from }) =>
        pack(
          points.map(([i, j]) => {
            const u = i - from[0],
              v = j - from[1];
            return [x + a * u - b * v, y + b * u + a * v];
          }),
        ),
      )
    : [];
  if (layer.turns && fire.length !== layer.shot[0].length) throw Error('Wrist clock ' + name);
  return { width: r, at: pack(points), fire: fire.flat(), load: poses.flat() };
}
const atlas = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
console.log(
  '// Rebuild with tools/guns/reflectionTracks.cjs and the mission gun table.\n// Four numbers per exposure in half pixels, from the muzzle end to the shoulder.',
);
console.log('type Track = { width: number; at: number[]; fire: number[]; load: number[] };');
console.log('// prettier-ignore');
console.log('export const tracks: Readonly<Record<string, Track>> = {');
for (const name of Object.keys(marks)) {
  const { width, at, fire, load } = project(name, atlas[name]);
  const groups = (a) => a.reduce((s, v, i) => s + (i % 20 === 0 ? '\n      ' : ' ') + v + ',', '');
  console.log(
    '  ' +
      name +
      ': { width: ' +
      width +
      ', at: [' +
      at.join(', ') +
      '], fire: [' +
      groups(fire) +
      (fire.length ? '\n    ' : '') +
      '], load: [' +
      groups(load) +
      '\n    ] },',
  );
}
console.log('};');
