// The offline survey contains the land and rigs, not the campaign sound bank.
// Keep sound on the page. Short contact and weather effects are made locally from
// filtered noise, the mission gust clock, current wheel speed and the planted boot.
import { gustAt } from '../../client/src/game/airTrack.ts';
import { boltAt, flash, galeRate, windAt } from '../../client/src/mission/operations/front.ts';
import { random } from '../../client/src/mission/operations/land.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import { acousticProfile, foot } from './soundHabitat.ts';
import type { Frame } from './messages.ts';

function bed(ctx: AudioContext, bus: AudioNode, buffer: AudioBuffer, rate: number, kind: BiquadFilterType) {
  const voice = ctx.createBufferSource(),
    tone = ctx.createBiquadFilter(),
    level = ctx.createGain(),
    pan = ctx.createStereoPanner();
  voice.buffer = buffer;
  voice.loop = true;
  voice.playbackRate.value = rate;
  tone.type = kind;
  tone.Q.value = 0.72;
  level.gain.value = 0;
  voice.connect(tone).connect(level).connect(pan).connect(bus);
  voice.start();
  return (amount: number, hz: number, position: number) => {
    const t = ctx.currentTime;
    tone.frequency.setTargetAtTime(hz, t, 0.17);
    level.gain.setTargetAtTime(amount, t, 0.14);
    pan.pan.setTargetAtTime(position, t, 0.13);
  };
}

function engine(ctx: AudioContext, bus: AudioNode) {
  const piston = ctx.createOscillator(),
    tone = ctx.createBiquadFilter(),
    level = ctx.createGain();
  piston.frequency.value = 32;
  piston.type = 'sawtooth';
  tone.type = 'lowpass';
  tone.frequency.value = 110;
  level.gain.value = 0;
  piston.connect(tone).connect(level).connect(bus);
  piston.start();
  return (rpm: number) => {
    const t = ctx.currentTime;
    piston.frequency.setTargetAtTime(24 + rpm * 67, t, 0.1);
    tone.frequency.setTargetAtTime(94 + rpm * 94, t, 0.1);
    level.gain.setTargetAtTime(rpm > 0 ? 0.085 + 0.052 * rpm : 0, t, 0.08);
  };
}

function mixer(ctx: AudioContext) {
  const rand = random(20313),
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 3.17), ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = rand() * 2 - 1;
  const master = ctx.createGain(),
    limit = ctx.createDynamicsCompressor();
  master.gain.value = 0;
  limit.threshold.value = -13;
  limit.ratio.value = 6;
  master.connect(limit).connect(ctx.destination);
  const wind = bed(ctx, master, noise, 0.61, 'lowpass'),
    grass = bed(ctx, master, noise, 0.87, 'bandpass'),
    hiss = bed(ctx, master, noise, 1.12, 'highpass'),
    tires = bed(ctx, master, noise, 0.49, 'bandpass'),
    motor = engine(ctx, master);
  let epoch = -1,
    step = -1,
    previousTime = -1,
    impact = 0,
    driving = false;
  let thunder: { at: number; pan: number; gain: number } | undefined;

  function burst(hz: number, gain: number, seconds: number, pan: number, delay = 0) {
    const source = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter(),
      envelope = ctx.createGain(),
      side = ctx.createStereoPanner();
    const t = ctx.currentTime + delay;
    source.buffer = noise;
    source.loop = true;
    source.playbackRate.value = 0.92 + 0.16 * rand();
    filter.type = 'bandpass';
    filter.Q.value = 0.83;
    filter.frequency.value = hz * (0.94 + 0.12 * rand());
    side.pan.value = pan;
    envelope.gain.setValueAtTime(0.0001, t);
    envelope.gain.linearRampToValueAtTime(gain, t + 0.007);
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    source.connect(filter).connect(envelope).connect(side).connect(master);
    source.start(t, rand() * 1.9);
    source.stop(t + seconds + 0.01);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      envelope.disconnect();
      side.disconnect();
    };
  }

  function frame(packet: Frame, site: Region, time = 0, still = false) {
    const now = ctx.currentTime,
      m = packet.motion,
      seat = !!m?.driving;
    const { climate, id } = site.province,
      seed = site.missionSeed ?? site.seed;
    const gust = gustAt(seed, time),
      direction = windAt(seed);
    const pan = 0.4 * Math.sin(Math.atan2(direction.x, -direction.z) - packet.cam.yaw);
    const front = packet.front,
      texture = acousticProfile(climate, id, front, gust);
    if (epoch !== packet.epoch || time < previousTime) {
      epoch = packet.epoch;
      step = m?.step ?? 0;
      previousTime = time;
      driving = seat;
      thunder = undefined;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(0.81, now, 0.08);
    }
    const muffled = seat ? 0.54 : 1;
    wind(texture.wind * muffled, texture.air, pan);
    grass(texture.floor * muffled, texture.grain, -pan * 0.7);
    hiss(texture.rain * muffled, texture.cut, pan * 0.23);
    const pace = Math.min(1, Math.abs(m?.speed ?? 0) / 22);
    motor(seat ? (m?.rpm ?? 0.15) : 0);
    tires(seat ? pace * (0.125 + 0.27 * (m?.slip ?? 0)) : 0, foot[m?.surface ?? 'soil'][0] * 0.73, 0);
    if (seat !== driving) {
      burst(156, 0.71, 0.24, 0);
      burst(592, 0.19, 0.1, 0, 0.048);
    }
    if (m && !seat && m.mode === 'ground' && (step !== (m.step ?? 0) || (impact <= 0.27 && m.travel.impact > 0.27))) {
      const [tone, duration, body] = foot[m.surface ?? 'soil'];
      const force = m.travel.impact > 0.27 ? 1.45 : m.sprint ? 1.19 : m.low ? 0.61 : 0.91;
      const side = (m.step ?? 0) % 2 ? 0.18 : -0.18;
      burst(body, 0.72 * force, 0.17, side);
      burst(tone, 0.19 * force, duration, side, 0.018);
      if (m.surface === 'water' || m.surface === 'mud') burst(tone * 0.57, 0.21 * force, duration * 0.88, side, 0.072);
    }
    if (!still && (climate === 'gale' || climate === 'rain')) {
      const rate = climate === 'gale' ? galeRate : 1;
      const { count, since } = flash(seed, time * rate);
      if (since >= 0 && since / rate < time - previousTime && front > 0.25) {
        const at = boltAt(seed, count, packet.cam),
          x = at.x - packet.cam.x,
          z = at.z - packet.cam.z;
        const far = Math.hypot(x, z, at.height);
        thunder = {
          at: time - since / rate + far / 340,
          pan: 0.62 * Math.sin(Math.atan2(x, -z) - packet.cam.yaw),
          gain: Math.min(1, 280 / far),
        };
      }
      if (thunder && time >= thunder.at) {
        burst(105, 1.7 * thunder.gain, 2.48, thunder.pan);
        burst(73, 1.5 * thunder.gain, 2.23, -thunder.pan, 0.16);
        thunder = undefined;
      }
    } else thunder = undefined;
    previousTime = time;
    impact = m?.travel.impact ?? 0;
    driving = seat;
    step = m?.step ?? 0;
  }

  function pause() {
    epoch = -1;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.018);
  }
  return { frame, pause };
}

export function fieldSound() {
  let ctx: AudioContext | undefined,
    mix: ReturnType<typeof mixer> | undefined,
    enabled = false;
  async function toggle() {
    const button = document.getElementById('sound') as HTMLButtonElement;
    button.disabled = true;
    try {
      if (enabled) {
        enabled = false;
        mix?.pause();
        await ctx?.suspend();
      } else {
        ctx ??= new AudioContext();
        mix ??= mixer(ctx);
        await ctx.resume();
        enabled = true;
      }
      button.textContent = enabled ? 'Sound on' : 'Sound off';
      button.setAttribute('aria-pressed', String(enabled));
    } catch {
      enabled = false;
      button.textContent = 'Sound unavailable';
      button.setAttribute('aria-pressed', 'false');
    } finally {
      button.disabled = false;
    }
  }
  return {
    toggle,
    pause: () => mix?.pause(),
    frame(packet: Frame, site: Region, time?: number, still?: boolean) {
      if (enabled) mix?.frame(packet, site, time, still);
    },
  };
}
