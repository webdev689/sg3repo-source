// straight.test.cjs : the perspective check passes a straight solid and names each crooked one
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  assert = require('assert'),
  bake = require('./bake.cjs'),
  straight = require('./straight.js'),
  { stand } = require('./view.js'),
  d = fs.mkdtempSync(path.join(os.tmpdir(), 'straight-')),
  f = (n, s) => {
    const p = path.join(d, n);
    fs.writeFileSync(p, `vec2 solid(vec3 p){${s}}`);
    return p;
  };
const still = { ...stand(), name: 'ready', box: [-0.15, -0.28, -0.36, 0.15, 0.2, 1.46] },
  BODY = 'return part(slab(p,-.018,.018,-.03,.03,-.03,.40,.001),PLATE);';
const tilt = (a, deg) => `p.${a}z=turn(${(deg / 57.29578).toFixed(5)})*p.${a}z;`,
  cases = [
    ['straight', BODY, 0],
    ['a real taper', 'return part(max(slab(p,-.018,.018,-.03,.03,-.03,.40,.001),(p.y+.27*p.z-.05)*.96),PLATE);', 0],
    ['tipped 3 degrees', tilt('y', 3) + BODY, 1],
    ['turned 3 degrees', tilt('x', 3) + BODY, 1],
    ['turned 1 degree', tilt('x', 1) + BODY, 1],
  ];
let failed = 0;
bake(
  cases.map(([n, s, bad], i) => ({ n, bad, src: [f(i + '.glsl', s)], poses: [still] })),
  (j, o, c) => {
    const r = straight(j.n, c, o),
      ok = !!r.length === !!j.bad;
    failed += !ok;
    console.log(ok ? 'ok  ' : 'FAIL', j.n, r[0] || '  nothing named');
  },
).then(() => {
  fs.rmSync(d, { recursive: true });
  assert(!failed, 'the perspective check is wrong');
});
