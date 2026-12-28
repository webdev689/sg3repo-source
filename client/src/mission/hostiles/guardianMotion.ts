// Thorax, neck and jaw in Bulwark 3.3 rig units and radians. The face can
// track independently of the shoulder girdle. Never turn the room's aim axis.
import type { BossForm } from '../../rules/enemies.ts';

const { sin, cos, PI } = Math;
function ease(from: number, to: number, value: number) {
  const u = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return u * u * (3 - 2 * u);
}
function beats(at: number) {
  return (a: number, b: number, c: number, d: number) => ease(a, b, at) * (1 - ease(c, d, at));
}

function stance() {
  return { x: 0, y: 0, z: 0, bank: 0, pitch: 0, turn: 0, look: 0, tilt: 0, nod: 0, raise: 0, thrust: 0, gape: 0 };
}
type Motion = ReturnType<typeof stance>;

// A watchful pause is part of the loop. Return to the same pose at both
// ends so stepping off the walk or coming out of an attack has a home.
function idle(m: Motion, form: BossForm, t: number) {
  const pulse = beats(t);
  switch (form) {
    case 'bulwark': {
      // Lock the plates with a short second push, then breathe out slowly.
      const draw = pulse(0, 0.23, 0.34, 0.78);
      const clamp = pulse(0.3, 0.42, 0.46, 0.61) + 0.45 * pulse(0.48, 0.57, 0.58, 0.73);
      m.pitch = 0.087 * clamp - 0.065 * draw;
      m.y = 3.2 * draw - 5.2 * clamp;
      m.z = 3 * clamp;
      m.nod = 0.21 * clamp - 0.1 * draw;
      m.gape = 0.24 * draw - 0.33 * clamp;
      m.raise = -2 * clamp;
      break;
    }
    case 'ravager': {
      // Two short fixations, then scent the floor without moving the feet.
      const watch = pulse(0.05, 0.13, 0.29, 0.43) - pulse(0.32, 0.44, 0.57, 0.7);
      const sniff = pulse(0.6, 0.72, 0.74, 0.84) + 0.62 * pulse(0.78, 0.86, 0.87, 0.96);
      m.look = 0.51 * watch;
      m.turn = 0.108 * watch;
      m.tilt = -0.11 * watch;
      m.nod = 0.27 * sniff;
      m.raise = -3 * sniff;
      m.thrust = 5.7 * sniff;
      m.y = -2.7 * sniff;
      m.gape = 0.34 * sniff;
      break;
    }
    case 'amalgamation': {
      const left = pulse(0.03, 0.15, 0.22, 0.51),
        right = pulse(0.27, 0.48, 0.54, 0.77);
      const swallow = pulse(0.51, 0.61, 0.68, 0.79) + 0.57 * pulse(0.74, 0.8, 0.82, 0.98);
      m.bank = 0.128 * (left - right);
      m.x = -4.1 * (left - right);
      m.pitch = 0.1 * swallow;
      m.y = 4.5 * left - 3.6 * right;
      m.tilt = 0.17 * right - 0.29 * swallow;
      m.look = 0.22 * (right - left);
      m.thrust = 6 * swallow;
      m.gape = 0.67 * swallow;
      break;
    }
    case 'tyrant': {
      const regard = pulse(0.06, 0.36, 0.48, 0.71),
        bow = pulse(0.45, 0.64, 0.7, 0.97);
      m.turn = -0.116 * regard;
      m.look = 0.43 * regard;
      m.nod = -0.21 * regard + 0.22 * bow;
      m.y = 3.6 * regard;
      m.raise = 3 * regard - 3 * bow;
      m.pitch = 0.066 * bow;
      break;
    }
  }
}
function cast(m: Motion, form: BossForm, at: number, phase: number, hand: number) {
  // One continuous curve across the lock and the release. Time zero is
  // shared by both clips. Nine is the committed contact, even on a rush.
  const pulse = beats(at);
  const hit = pulse(4, 9, 10, 17),
    settle = pulse(10, 14, 14, 23);
  switch (form) {
    case 'bulwark': {
      const block = pulse(-15, -9, -7, 0),
        lift = pulse(-7, 0, 3, 8);
      const rush = phase === 4 ? pulse(-11, -3, 5, 10) : 0;
      m.y = -6 * block + 4 * lift - 7 * hit + 1.5 * settle;
      m.pitch = 0.13 * block - 0.111 * lift + 0.136 * hit + 0.11 * rush;
      m.z = 4 * block + 5 * rush;
      m.gape = -0.68 * block - 0.31 * lift;
      m.thrust = 4 * hit;
      m.nod = 0.2 * block + 0.14 * hit;
      break;
    }
    case 'ravager': {
      const rush = phase === 4;
      const coil = pulse(-15, -6, 0, 6),
        slash = pulse(0, 7, 8, 14);
      const roll = hand * (coil - 0.83 * slash + 0.41 * settle);
      m.bank = (rush ? 0.045 : 0.128) * roll;
      m.turn = (rush ? 0.09 : 0.255) * roll;
      m.x = (rush ? 2 : 5) * roll;
      m.y = -6 * coil + 3 * slash - 2 * hit;
      m.z = -3 * coil + (rush ? 8 : 5) * slash;
      // The eyes stay on the target as the shoulder turns past them.
      m.look = -1.1 * m.turn;
      m.tilt = -m.bank;
      m.nod = 0.25 * coil - 0.23 * slash;
      m.thrust = (rush ? 7 : 5) * slash;
      m.gape = -0.51 * coil + 0.65 * slash;
      break;
    }
    case 'amalgamation': {
      const rise = pulse(-14, -7, -5, 2),
        wave = pulse(-7, -1, 4, 9),
        tear = pulse(7, 11, 13, 20);
      const heave = (rise - wave + 0.48 * tear) * (phase === 5 ? -1 : 1);
      m.bank = 0.122 * heave;
      m.x = 5 * heave;
      m.y = -4 * rise + 4.6 * wave - 4.7 * tear;
      m.pitch = 0.1 * rise - 0.092 * wave + 0.143 * tear;
      m.tilt = 0.32 * heave;
      m.nod = -0.23 * wave + 0.14 * tear;
      m.thrust = 3.5 * rise + 7 * tear;
      m.gape = 0.45 * rise - 0.38 * wave + 0.74 * tear;
      m.turn = -0.137 * heave;
      break;
    }
    case 'tyrant': {
      const gather = pulse(-15, -6, 1, 6),
        hold = pulse(-11, -2, 5, 10);
      const order = pulse(4, 8, 10, 18);
      m.y = 5.3 * gather - 4.4 * order + 1.8 * settle;
      m.pitch = -0.093 * hold + 0.125 * order;
      m.nod = -0.113 * gather + 0.236 * order;
      m.raise = 3.6 * hold;
      m.gape = -0.89 * hold + 0.59 * order;
      m.turn = (phase === 3 ? 0.17 : 0.071) * (gather - hit);
      m.look = -m.turn;
      break;
    }
  }
}

function outcry(m: Motion, form: BossForm, t: number, hand: number) {
  const pulse = beats(t);
  switch (form) {
    case 'bulwark': {
      const brace = pulse(0, 0.13, 0.2, 0.36),
        roar = pulse(0.18, 0.32, 0.63, 0.95);
      m.y = -5 * brace + 3 * roar;
      m.z = 5 * brace;
      m.thrust = 6 * roar;
      m.pitch = 0.115 * brace - 0.055 * roar;
      m.gape = -0.62 * brace;
      m.nod = 0.3 * brace - 0.165 * roar;
      break;
    }
    case 'ravager': {
      const jaws = pulse(0.1, 0.22, 0.24, 0.4) + pulse(0.47, 0.57, 0.61, 0.79);
      const yank = hand * (pulse(0.06, 0.24, 0.28, 0.47) - pulse(0.38, 0.6, 0.63, 0.89));
      m.x = 4 * yank;
      m.turn = 0.16 * yank;
      m.bank = 0.117 * yank;
      m.look = 0.31 * yank;
      m.gape = -1.28 * jaws;
      m.thrust = 8 * jaws;
      m.nod = 0.36 * jaws;
      break;
    }
    case 'amalgamation': {
      const retch = pulse(0.07, 0.25, 0.66, 0.94);
      const whip = sin(t * PI * 5) * retch;
      m.y = 3.6 * whip;
      m.bank = 0.146 * whip;
      m.tilt = -0.34 * whip;
      m.pitch = 0.21 * retch;
      m.turn = 0.19 * whip;
      m.thrust = 9 * retch;
      m.gape = -0.72 * pulse(0.28, 0.37, 0.4, 0.46);
      break;
    }
    case 'tyrant': {
      const rise = pulse(0.07, 0.38, 0.56, 0.71),
        command = pulse(0.55, 0.69, 0.73, 1);
      m.y = 5 * rise - 6 * command;
      m.nod = -0.13 * rise + 0.44 * command;
      m.pitch = -0.064 * rise + 0.2 * command;
      m.gape = -1.1 * command;
      m.thrust = 5 * command;
      break;
    }
  }
}

export function motion(
  form: BossForm,
  action: string,
  t: number,
  phase: number,
  blow: number,
  mask: number,
  leadingSide = 0,
) {
  const m = stance();
  const hand = mask === 1 ? 1 : mask === 2 ? -1 : phase === 1 ? leadingSide || -1 : 1;
  switch (action) {
    case 'idle':
      idle(m, form, t);
      break;
    case 'walk': {
      const a = 2 * PI * t;
      if (form === 'bulwark') {
        m.pitch = 0.077 * cos(2 * a - 0.47);
        m.nod = -0.1 * cos(2 * a - 1);
        m.turn = 0.06 * sin(a);
      } else if (form === 'ravager') {
        m.turn = 0.158 * cos(a + 0.6);
        m.look = -m.turn;
        m.nod = -0.15 * sin(2 * a);
        m.thrust = 3.2 * sin(2 * a + 0.5);
        m.pitch = 0.082 * sin(2 * a);
      } else if (form === 'amalgamation') {
        m.bank = 0.087 * cos(a + 0.5) + 0.033 * sin(3 * a);
        m.look = 0.23 * cos(a);
        m.tilt = -0.15 * sin(2 * a);
        m.gape = 0.23 * (1 - cos(2 * a));
        m.thrust = 4.7 * sin(2 * a);
      } else {
        m.turn = -0.108 * sin(a);
        m.look = 0.092 * sin(a - 0.45);
        m.raise = -2.5 * cos(2 * a - 0.55);
        m.nod = 0.07 * cos(2 * a - 0.7);
      }
      break;
    }
    case 'windup':
    case 'attack':
      cast(m, form, blow, phase, hand);
      break;
    case 'rage':
      outcry(m, form, t, hand);
      break;
    case 'hit': {
      const recoil = beats(t)(0, 0.27, 0.34, 0.82),
        recover = beats(t)(0.32, 0.63, 0.67, 1);
      const flinch = hand * (recoil - 0.55 * recover);
      if (form === 'bulwark') {
        m.pitch = 0.19 * recoil;
        m.y = -5.5 * recoil;
        m.gape = -0.67 * recoil;
      } else if (form === 'ravager') {
        m.turn = -0.17 * flinch;
        m.look = -0.33 * flinch;
        m.x = -3 * flinch;
        m.thrust = -4 * recoil;
      } else if (form === 'amalgamation') {
        m.bank = 0.137 * flinch;
        m.tilt = 0.36 * flinch;
        m.nod = 0.25 * recover;
        m.gape = 0.42 * recover;
      } else {
        m.tilt = -0.14 * flinch;
        m.raise = 4 * recoil;
        m.nod = 0.24 * recover;
        m.gape = -0.56 * recoil;
      }
      break;
    }
  }
  // Keep the resting attitude through the transition onto the deck.
  const live = action.startsWith('death') ? 1 - ease(0, 0.28, t) : 1;
  if (form === 'ravager') {
    m.pitch += 0.093 * live;
    m.thrust += 5 * live;
    m.nod -= 0.092 * live;
    m.y -= 2 * live;
  }
  if (form === 'tyrant') {
    m.pitch -= 0.051 * live;
    m.raise += 2 * live;
    m.nod -= 0.063 * live;
    m.y += 2 * live;
  }
  return m;
}
