// The sliders that move a hand: each one's key, name, reach and unit. A long gun has them for its left hand alone.
const BARS = [
  ['along', 'Along the gun', -67, 95, 'mm'],
  ['round', 'Round the gun', -30, 60, '°'],
  ['twist', 'Twist', -25, 25, '°'],
  ['off', 'Off the gun', -22, 25, 'mm'],
  ['fingers', 'Fingers closed', 0, 100, '%'],
  ['arm', 'Forearm', -40, 40, '°'],
];
// A handgun is held in both hands, and either can be moved.
const BRACE = [
  ['along', 'Along the gun', -40, 40, 'mm'],
  ['across', 'Left / right', -40, 40, 'mm'],
  ['height', 'Down / up', -40, 40, 'mm'],
  ['twist', 'Twist', -45, 45, '°'],
  ['tilt', 'Tilt', -45, 45, '°'],
  ['fingers', 'Fingers closed', 0, 100, '%'],
  ['knuckles', 'Knuckles in / out', -12, 12, 'mm'],
  ['thumb', 'Thumb down / up', -30, 30, 'mm'],
  ['out', 'Thumb in / out', -30, 30, 'mm'],
  ['arm', 'Forearm', -60, 60, '°'],
];
const gripText = (gun, hand, at, list) =>
  `${gun.name} ${hand}: ` +
  list.map(([k, n, , , u]) => `${n.toLowerCase()} ${Math.round(at[k])}${u === '°' ? '' : ' '}${u}`).join(', ');
// Dragging a long gun's view up and down slides the hand along it, and sideways carries it round; a handgun's hand goes
// where the pointer does.
function dragHold(c, { sidearm, from, set, long, sync }) {
  let start = null;
  c.onpointerdown = (e) => {
    start = [e.clientX, e.clientY, from()];
    c.setPointerCapture(e.pointerId);
  };
  c.onpointermove = (e) => {
    if (!start) return;
    const s = c.width / c.clientWidth,
      dx = (e.clientX - start[0]) * s,
      dy = (e.clientY - start[1]) * s;
    if (sidearm()) {
      set('across', start[2].across + dx * 2);
      set('height', start[2].height - dy * 2);
    } else {
      set('along', start[2].along - dy * (long() ? 5 : 12));
      set('round', start[2].round + dx * 6);
    }
    sync();
  };
  c.onpointerup = c.onpointercancel = () => (start = null);
}
