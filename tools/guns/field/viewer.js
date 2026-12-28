// The optional review panel runs inside the original armory renderer.
// It reads the workbench's resolved fit. No copy of the model or pose logic.
{
  const bench = window.WORKBENCH,
    get = bench.$,
    panel = get('soldier');
  const context = get('actor').getContext('2d'),
    view = get('actor-view'),
    step = get('actor-step'),
    play = get('actor-play');
  const angles = ['Front', 'Front right', 'Right', 'Rear right', 'Back', 'Rear left', 'Left', 'Front left'];
  const actions = ['Ready', 'Aim', 'Fire', 'Recharge', 'Walk', 'Sprint'];
  let dir = 2,
    pose = 0,
    active = 0,
    resume = false;
  function draw() {
    if (panel.hidden || !panel.open) return;
    const key = bench.model(),
      weapon = GUNS[key].name;
    const { sight, barrel, grip, mag } = bench.fit;
    const t = +step.value / 1000;
    const fx = { weapon, dir, hand: bench.hand(), sight, fit: { sight, barrel, grip, mag } };
    if (pose === 1) fx.aim = 1;
    if (pose === 2) {
      fx.aim = 1;
      fx.shot = t * byGun.get(weapon).ads.total;
    }
    if (pose === 3) fx.reload = t;
    if (pose === 4) {
      fx.walk = true;
      fx.gait = Math.min(959, t * 960);
    }
    if (pose === 5) fx.sprint = Math.min(15, Math.floor(t * 16));
    const bytes = new Uint8ClampedArray(flat(gunCell(fx)).buffer);
    context.putImageData(new ImageData(bytes, 96, 80), 0, 0);
    view.textContent = angles[dir] + ' · ' + (dir + 1) + '/8';
  }
  function stop(paused = false) {
    cancelAnimationFrame(active);
    active = 0;
    resume = paused;
    play.textContent = 'Play';
  }
  function refresh() {
    stop();
    const weapon = GUNS[bench.model()].name;
    panel.hidden = !FIELD[weapon];
    get('field-fit').textContent = weapon;
    draw();
  }
  function choose(i) {
    stop();
    pose = i;
    get('actor-poses')
      .querySelectorAll('button')
      .forEach((b, j) => b.setAttribute('aria-pressed', i === j));
    step.value = [0, 0, 110, 460, 340, 240][i];
    step.parentElement.hidden = i < 2;
    draw();
  }
  actions.forEach((name, i) => {
    const b = document.createElement('button');
    b.textContent = name;
    b.onclick = () => choose(i);
    get('actor-poses').append(b);
  });
  get('actor-prev').onclick = () => {
    dir = (dir + 7) % 8;
    draw();
  };
  get('actor-next').onclick = () => {
    dir = (dir + 1) % 8;
    draw();
  };
  step.oninput = () => {
    stop(+step.value < 1000);
    draw();
  };
  play.onclick = () => {
    if (active) return stop(true);
    const def = byGun.get(GUNS[bench.model()].name);
    const duration = [
      0,
      0,
      def.ads.total,
      ARMORY.types[bench.variant()].reload * 1000 * (bench.fit.mag === 2 ? 0.75 : 1),
      960,
      640,
    ][pose];
    // The range can start compiling while the phone turns. Start on the first
    // displayed frame and keep a long rendering stall from skipping the whole
    // preview. This clock belongs only to the soldier inspector.
    let elapsed = resume ? (duration * step.value) / 1000 : 0,
      last;
    play.textContent = 'Pause';
    function tick(now) {
      if (last !== undefined) elapsed += Math.max(0, Math.min(100, now - last));
      last = now;
      step.value = Math.min(1000, Math.round((1000 * elapsed) / duration));
      draw();
      if (+step.value === 1000) stop();
      else active = requestAnimationFrame(tick);
    }
    active = requestAnimationFrame(tick);
  };
  panel.ontoggle = refresh;
  window.addEventListener('gun', refresh);
  choose(0);
  refresh();
}
