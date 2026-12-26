// Every inventory picture a gun can have, large and small, drawn outside a browser: 81 ways to fit it out. Nothing
// may run into the frame, every part must touch another, the whole must hang together, whatever is on the muzzle must
// sit on the bore, and Dorset's violet keeps to its share.
const fs = require('fs'),
  vm = require('vm'),
  D = __dirname + '/../',
  GUNS = ['m16', 'barrage', 'longwatch'],
  BORE = { m16: 19, barrage: 19, longwatch: 22 },
  c = vm.createContext({ console, atob, GUNS: { m16: {}, barrage: {}, longwatch: {} } });
let bad = 0,
  n = 0;
vm.runInContext(
  ['finish', 'kit', 'skin', 'icon']
    .map((f) => `page/src/${f}.js`)
    .concat(GUNS.map((g) => `guns/${g}/icon.js`))
    .map((f) => fs.readFileSync(D + f, 'utf8'))
    .concat(
      'globalThis.make=(g,fit,co=0,de=0)=>GUNS[g].icon(easel(skinned(co,de),0),fit);globalThis.kinds=[COLOURS.length,DESIGNS.length]',
    )
    .join('\n')
    .replace(/if\(typeof module[^\n]*/g, ''),
  c,
);
const no = (...a) => {
    bad++;
    if (bad < 15) console.log(...a);
  },
  whole = (p, w, h) => {
    const on = (i) => p[i * 4 + 3] > 0,
      seen = new Set();
    let groups = 0;
    for (let i = 0; i < w * h; i++)
      if (on(i) && !seen.has(i)) {
        groups++;
        const q = [i];
        seen.add(i);
        for (const j of q)
          for (const k of [j - 1, j + 1, j - w, j + w])
            if (k >= 0 && k < w * h && on(k) && !seen.has(k)) {
              seen.add(k);
              q.push(k);
            }
      }
    return groups;
  };
for (const g of GUNS) {
  let lo = 1,
    hi = 0;
  for (let i = 0; i < 81; i++) {
    const fit = { sight: i % 3, barrel: ((i / 3) | 0) % 3, grip: ((i / 9) | 0) % 3, mag: (i / 27) | 0 },
      id = g + ' ' + Object.values(fit),
      e = c.make(g, fit),
      all = new Map();
    n++;
    e.parts.forEach(({ g: cells, name }, k) => {
      for (const [i, [m, s]] of cells) {
        const x = i % 128,
          y = (i / 128) | 0;
        if (x < 2 || x > 125 || y < 2 || y > 53) no(id, name, 'runs into the frame at', x, y);
        if (!(s > -20 && s < 20) || !'SPVGBE'.includes(m)) no(id, name, 'no tone at', x, y);
        (all.get(i) || all.set(i, []).get(i)).push(k);
      }
    });
    e.parts.forEach(({ g: cells, name }, k) => {
      if (
        ![...cells.keys()].some((i) =>
          [0, 1, -1, 2, -2, 128, -128, 256, -256].some((d) => all.get(i + d)?.some((j) => j !== k)),
        )
      )
        no(id, name, 'touches nothing');
    });
    const tip = [...e.parts.find((p) => p.name === ['barrel', 'silencer', 'muzzle brake'][fit.barrel]).g.keys()],
      far = Math.max(...tip.map((i) => i % 128)),
      ys = tip.filter((i) => i % 128 === far - 1).map((i) => (i / 128) | 0),
      mid = (Math.min(...ys) + Math.max(...ys)) / 2;
    if (Math.abs(mid - BORE[g]) > 0.5) no(id, 'muzzle off the bore, on row', mid);
    for (const small of [0, 1]) {
      const w = small ? 64 : 128,
        h = (w * 7) / 16,
        p = e.px(small);
      if (p.length !== w * h * 4) no(id, 'wrong size');
      if (whole(p, w, h) !== 1) no(id, small ? 'small' : 'large', 'is in', whole(p, w, h), 'pieces');
    }
    const p = e.px(),
      lit = [];
    for (let k = 0; k < p.length; k += 4) if (p[k + 3]) lit.push(p[k] > p[k + 1] + 14 && p[k + 2] > p[k + 1] + 14);
    const v = lit.filter(Boolean).length / lit.length;
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  console.log(g, 'violet', (lo * 100).toFixed(1) + ' to ' + (hi * 100).toFixed(1) + '%');
  if (lo < 0.01 || hi > 0.05) no(g, 'violet out of its share');
  for (let co = 0; co < c.kinds[0]; co++)
    for (let de = 0; de < c.kinds[1]; de++)
      for (const small of [0, 1]) {
        n++;
        if (
          c
            .make(g, { sight: 0, barrel: 0, grip: 0, mag: 0 }, co, de)
            .px(small)
            .some((v) => !(v >= 0))
        )
          no(g, co, de, 'has no colour');
      }
}
console.log(n, 'inventory pictures,', bad, 'wrong');
process.exitCode = bad ? 1 : 0;
