// node tools/guns/reloadRig.cjs <firearms.json> > client/src/mission/arms/reloadTransforms.ts
// Keep the two reload clocks registered to the camera that produced each tile.
const { READY } = require('./kit/poses.js');
const { stand, mul } = require('./kit/view.js');

function rig(name, gun) {
  const id = name === 'Sentry' ? 'm16' : name.toLowerCase();
  const model = require('./guns/' + id + '/gun.js');
  const { moves } = model;
  const base = stand(model.ready || READY);
  const indices = [];
  const frames = [...new Set(moves.reload.map((c) => c[0]))];
  const coordinates = frames.map((frame) => {
    const at = stand(moves.poses[frame]);
    const R = mul(
      at.R,
      base.R[0].map((_, i) => base.R.map((r) => r[i])),
    );
    const T = at.T.map((t, j) => t - R[j].reduce((s, r, i) => s + r * base.T[i], 0));
    return [...R.flat(), ...T].map((v) => Math.round(v * 100000));
  });
  for (const view of gun.views) {
    for (const clock of view.reload)
      for (const [tick, slot] of clock.cells.entries()) {
        const count = clock.cells.length;
        // The short vent reel advances over the catch on exposure five.
        const n =
          moves.vents && count === 23 && tick === 5 ? 6 : Math.round((tick * (moves.reload.length - 1)) / (count - 1));
        const index = frames.indexOf(moves.reload[n][0]);
        if (indices[slot] !== undefined && indices[slot] !== index)
          throw Error('Conflicting reload exposures on ' + name + ' ' + slot);
        indices[slot] = index;
      }
    if (indices.length !== view.poses.length || Array.from(indices).includes(undefined))
      throw Error('Missing pose ' + name);
  }
  return { id, frames, indices, coordinates, model };
}
module.exports = rig;

if (require.main === module) {
  const guns = JSON.parse(require('node:fs').readFileSync(process.argv[2], 'utf8'));
  console.log('// Rebuild from the mission atlas and the kit poses with tools/guns/reloadRig.cjs.');
  console.log('// One rigid transform from the ready camera to each distinct pose. Units of 1e-5.');
  console.log('type Rig = { index: number[]; transforms: number[][] };');
  console.log('// prettier-ignore');
  console.log('export const rigs: Readonly<Record<string, Rig>> = {');
  for (const [name, g] of Object.entries(guns)) {
    const { indices, coordinates } = rig(name, g);
    console.log('  ' + name + ': { index: [' + indices.join(', ') + '], transforms: [');
    for (const row of coordinates) console.log('    [' + row.join(', ') + '],');
    console.log('  ] },');
  }
  console.log('};');
}
