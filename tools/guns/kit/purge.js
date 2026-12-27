// A Crimson gun lets its heat out. `holds`: a stand, how many pictures it is held, how far the steam has come, how hot
// the metal is, and how far the left hand has let go of the hot guard: 0 on it, 1 clear of it. While the vent stands
// open, `settle` rocks on what is left of the pressure: two pictures up, two down, less each time.
module.exports = (poses, holds, away = (id, t) => [[id, 'in', 'own'], [id, 'in', 'back'], t]) => {
  const count = holds.reduce((n, h) => n + h[1], 0),
    cut = (i) => Math.round((1000 * i) / count),
    reload = [],
    vents = [];
  let beat = 0;
  for (const [id, n, age, heat, off = 0] of holds) {
    let name = id;
    if (id === 'settle') {
      const k = (beat % 2 ? -1 : 1) * heat,
        { turn, shift } = poses.settle;
      name = 'settle' + beat++;
      poses[name] = {
        ...poses.settle,
        turn: [turn[0] + 0.7 * k, turn[1] + 1.5 * k, turn[2] - 1.8 * k],
        shift: [shift[0], shift[1] + 0.0028 * k, shift[2] - 0.002 * k],
      };
    }
    const { lift = 0 } = poses[name];
    for (let i = 0; i < n; i++) {
      const at = reload.length;
      reload.push([name, 'in', off ? away(name, off) : 'own', cut(at + 1) - cut(at)]);
      vents.push(heat || age || lift ? { age, heat, lift } : 0);
    }
  }
  delete poses.settle;
  return { poses, reload, vents };
};
