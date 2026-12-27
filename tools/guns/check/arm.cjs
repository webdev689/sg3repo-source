// arm.cjs [pagedir] [gun] : in the ready view and every picture of the reload, with each magazine and hold, in skin
// and in steel, an arm goes on off the bottom of the picture. None ends in sight, none runs into a side, where a wide
// screen would show it cut. Another magazine or hold is looked at only in the pictures it changes

const { inspect } = require('./holes.cjs'),
  dir = require('fs').realpathSync(process.argv[2] || __dirname + '/../page');

inspect(dir, process.argv[3], async () => {
  const W = WORKBENCH,
    S = await W.opened(),
    o = [],
    w = 192,
    press = (k, i) => W.$('fit-' + k).children[i].click();
  for (const frame of [0, 1]) {
    press('frame', frame);
    for (const [mag, grip] of [
      [0, 0],
      [1, 0],
      [2, 0],
      [0, 1],
    ]) {
      if (!W.legal('grip', grip) || !W.legal('mag', mag)) continue;
      press('grip', grip);
      press('mag', mag);
      const extra = mag && !GUNS[W.model()].pistol;
      const changed = extra ? /mag|push|away/ : grip ? /own|back|away/ : /./;
      for (const [n, c] of [['ready'], ...W.reel().map((c, i) => [i, c])]) {
        if (c ? !changed.test(JSON.stringify(c[2] ?? 'none')) : extra) continue;
        const l = c ? W.moved(S, c) : W.whole('ready'),
          { hand, body, rows } = l,
          N = w * rows,
          done = new Uint8Array(N),
          say = [];

        if (!hand) throw new Error('No arm on ' + W.model() + ' picture ' + n);
        const shows = (i) => hand.z[i] > 0 && (!body.z[i] || hand.z[i] < body.z[i]);
        // The kick and the walk lift the ready picture. The reload's stand still, so their last rows are never seen.
        const shown = c ? 108 : rows;
        let side = 0;
        for (let y = 0; y < shown; y++) side += shows(y * w) + shows(y * w + w - 1);
        if (side) say.push('runs into the side, ' + side + ' pixels');
        for (let i = 0; i < N; i++)
          if (hand.z[i] > 0 && !done[i]) {
            const h = [i];
            done[i] = 1;
            let foot = 0;
            for (let k = 0; k < h.length; k++) {
              const j = h[k],
                x = j % w;
              foot += j >= N - w;
              for (const q of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w])
                if (q >= 0 && q < N && hand.z[q] > 0 && !done[q]) {
                  done[q] = 1;
                  h.push(q);
                }
            }
            if (h.length > 150 && foot < 8) say.push('ends in sight at row ' + Math.floor(Math.max(...h) / w));
          }

        o.push([`frame ${frame} mag ${mag} grip ${grip} picture ${n}`, say]);
      }
    }
  }
  return o;
});
