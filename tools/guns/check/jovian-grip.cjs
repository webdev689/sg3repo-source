// node check/jovian-grip.cjs [gun ...] — source-only. Uses the same Mesa host as the inventory bake.
// The solver closes on a simplified envelope. Check its answer against the actual magazine GLSL, including
// the neck, valve bosses and ribs that the envelope leaves out.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { carried } = require('../kit/poses.js');
const { stand } = require('../kit/view.js');
const mags = require('../kit/mags.js');
const { KIT } = require('../page/src/kit.js');
const read = (file) => readFileSync(join(__dirname, '..', file), 'utf8');
const source = ['skeleton', 'gun', 'hand', 'grip', 'moves'].map((name) => read('page/src/' + name + '.js'));
const { V, FINGERS, GRIP, ELBOW, holdsOf, regrip, skeleton, sense, eyed, tube, box, solids } = new Function(
  'module',
  source.join('\n;') + '\nreturn {V,FINGERS,GRIP,ELBOW,holdsOf,regrip,skeleton,sense,eyed,tube,box,solids}',
)(undefined);
const width = 65,
  digits = [...FINGERS, 'thumb'];
const vs = `#version 300 es
void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}`;
function sample(model, part, bones) {
  const { LONG, OPEN } = mags[part];
  const fs = `#version 300 es
precision highp float;
precision highp int;
#define LONG ${LONG}
#define OPEN ${OPEN}
uniform vec4 startBone, endBone;
layout(location=0) out vec4 result;
layout(location=1) out vec4 spare;
layout(location=2) out vec4 other;
${read('kit/solid.glsl')}
${read(model)}
void main(){
  vec4 p = mix(startBone, endBone, (gl_FragCoord.x - .5) / ${width - 1}.);
  float d = solid(p.xyz).x;
  result = vec4(d - p.w, d, p.xy) * 1000.;
  spare = other = vec4(0.);
}`;
  const out = execFileSync('python3', [join(__dirname, '../kit/mesa.py')], {
    input: JSON.stringify({ vs, fs, width, height: 1, poses: bones }),
  });
  // mesa.py returns three RGBA32F targets for each pose. Read the first target.
  const pixels = new Float32Array(out.buffer, out.byteOffset, out.byteLength / 4);
  assert.equal(pixels.length, bones.length * 3 * width * 4);
  return bones.flatMap((_, i) => {
    const label = i < 7 ? 'palm' : digits[Math.floor((i - 7) / 3)];
    return Array.from({ length: width }, (_, j) => {
      const at = (i * 3 * width + j) * 4;
      const [gap, axis, x, y] = pixels.subarray(at, at + 4);
      assert([gap, axis, x, y].every(Number.isFinite), 'invalid sample');
      return { label, gap, axis, x, y };
    });
  });
}
function check(id, gun, index) {
  const part = KIT.mag[index].part.slice(4),
    hold = holdsOf(gun, index).mag;
  const grip = regrip(GRIP, GRIP.from, gun.clasps[index].move, ELBOW, hold);
  const hand = skeleton(grip.pose),
    basis = sense(hand, grip.at, hold);
  const well = gun.mounts.well;
  const local = (p) => V.sub(basis.toGun(p), well);
  const endpoint = (p, r) => [...local(p), r * basis.u];
  // skeleton.js stores seven palm pieces then three tapered capsules per digit.
  const bones = solids(hand)
    .slice(7, 29)
    .map(([p, q, r, s]) => ({ startBone: endpoint(p, r), endBone: endpoint(q, s) }));
  // The cell scene transform must carry the same grip on every closed-hand exposure.
  let frames = 0;
  for (const [pose, slot, place] of gun.moves.reload) {
    if (place !== 'mag') continue;
    frames++;
    const cell = carried(stand(gun.moves.poses[pose]), gun.moves.pulled[slot]);
    const inView = eyed(grip, cell, { sag: 0.85, low: 1 });
    const moved = skeleton(inView.pose),
      at = sense(moved, inView.at, hold);
    for (const [finger, joints] of Object.entries(hand.joints)) {
      for (const [j, p] of joints.entries()) {
        const q = basis.toGun(p);
        const expected = V.add(
          cell.T,
          cell.R.map((row) => V.dot(row, q)),
        );
        const actual = at.toGun(moved.joints[finger][j]);
        assert(V.len(V.sub(expected, actual)) < 1e-6, gun.name + ' ' + part + ' ' + pose + ' lost ' + finger + ' ' + j);
      }
    }
  }
  assert(frames, gun.name + ' reload never grips the cell');
  const samples = sample('guns/' + id + '/' + gun.mag.solid, part, bones);
  const closest = (points) => points.reduce((a, b) => (a.gap < b.gap ? a : b));
  const bad = [];
  const byPart = ['palm', ...digits].map((name) => closest(samples.filter((p) => p.label === name)));
  const palm = byPart[0],
    thumb = byPart.at(-1);
  // A finger can touch the near wall at its base and still wrap around the far wall with its tip.
  const contact = FINGERS.filter((name) => samples.some((p) => p.label === name && p.gap <= 3 && p.x * thumb.x < 0));
  if (thumb.gap > 3 || contact.length !== FINGERS.length) {
    bad.push('need thumb and four opposing fingers, nearest x in mm ' + byPart.map((p) => p.x.toFixed(1)).join(' '));
  }
  // Skin compresses against the ribs. A joint centre must always stay outside the solid.
  const inside = samples.reduce((a, b) => (a.axis < b.axis ? a : b));
  if (inside.axis < 0) {
    bad.push(inside.label + ' centre ' + (-inside.axis).toFixed(1) + ' mm inside cell at y=' + inside.y.toFixed(1));
  }
  const finger = closest(byPart.slice(1));
  if (palm.gap < -7) bad.push('palm too deep');
  if (finger.gap < -5) bad.push(finger.label + ' too deep');
  const detail = byPart.map((p) => p.gap.toFixed(1)).join(' ');
  console.log(
    gun.name,
    part,
    frames,
    'frames, gaps in mm (palm to thumb)',
    detail,
    contact.length,
    'opposed',
    bad.join(', '),
  );
  if (bad.length) process.exitCode = 1;
}
const models = ['horizon', 'firmament', 'oracle', 'warden', 'undertow'];
for (const id of process.argv.length > 2 ? process.argv.slice(2) : models) {
  assert(models.includes(id), 'unknown Jovian gun ' + id);
  const gun = require('../guns/' + id + '/gun.js');
  // Give the authored contact expressions their normal workbench scope.
  const clasps = gun.clasps.map((c) => ({ ...c, gap: new Function('box', 'tube', 'return ' + c.gap)(box, tube) }));
  assert.equal(clasps.length, id === 'undertow' ? 2 : 3);
  for (const index of clasps.keys()) check(id, { ...gun, clasps }, index);
}
