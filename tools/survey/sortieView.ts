// The mission prototype on the drawing thread: its rules stepped against the field's own walls, its creatures stood in
// the scene, and the game's own hands, vitals, compass and prompts over it.
import { Arms } from '../../client/src/mission/arms/arms.ts';
import { guns, type WeaponState } from '../../client/src/mission/arms/guns.ts';
import type { InputMode } from '../../client/src/mission/arms/hud.ts';
import { C } from '../../client/src/mission/arms/painter.ts';
import { facing } from '../../client/src/mission/field/fronts.ts';
import { rgba } from '../../client/src/mission/field/kit.ts';
import { indexAt } from '../../client/src/mission/hostiles/anim.ts';
import { Hostiles } from '../../client/src/mission/hostiles/hostiles.ts';
import { fieldRay, type FieldDamage } from '../../client/src/mission/operations/fieldDamage.ts';
import { distance, type XZ } from '../../client/src/mission/operations/land.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import type { Camera, G, Picture, Point } from '../../client/src/mission/render/g.ts';
import { drawCompass } from '../../client/src/mission/scene/compass.ts';
import { compassPin } from '../../client/src/mission/scene/compassPin.ts';
import { fieldPen } from '../../client/src/mission/scene/gear.ts';
import { drawPrompt } from '../../client/src/mission/scene/prompt.ts';
import { edges, screenOf } from '../../client/src/mission/scene/screen.ts';
import { enemySize } from '../../client/src/mission/scene/shared.ts';
import { Hold, rules } from './hold.ts';
import { planMission } from './holdPlan.ts';
import { holdView } from './holdView.ts';
import { jobsView } from './jobsView.ts';
import type { MissionAsk, MissionFrame, Sheet } from './messages.ts';
import { clock, tones, type Aim, type MissionView, type Row } from './missionView.ts';
import { eyeHigh, standIn, type Creature, type Kind, type Shot } from './skirmish.ts';
import { Sortie } from './sortie.ts';
import { Ground, landAt, type Spot } from './sortiePlan.ts';
import { walkEye } from './views.ts';

export class SortieView {
  private readonly ctx: OffscreenCanvasRenderingContext2D;
  private readonly sheets: Record<Kind, { art: ImageBitmap; table: Sheet }>;
  private readonly cels = new Map<string, Picture>();
  private readonly shade = rgba(28, 14);
  private who = '';
  private readonly badge = rgba(56, 56);
  private sortie: Sortie | Hold | undefined;
  /** What is this kind of mission's alone. */
  private own: MissionView | undefined;
  private run = 0;
  private damage: FieldDamage | undefined;
  private aim = 0;
  private lag = 100;
  private bob = 0;
  private pace = 0;
  private bolt: (Shot & { at: number }) | undefined;

  constructor(canvas: OffscreenCanvas, sheets: Record<Kind, { art: ImageBitmap; table: Sheet }>) {
    this.ctx = canvas.getContext('2d')!;
    this.sheets = sheets;
    void Arms.prepare(2);
    const ink = this.shade.getContext('2d')!;
    // The field cuts a picture out where its alpha falls under a half, so the shadow thins by a fixed dither.
    for (let i = 0; i < 28 * 14; i++) {
      const far = (((i % 28) - 13.5) / 14) ** 2 + ((Math.floor(i / 28) - 6.5) / 7) ** 2;
      if (far > 0.45 + (((i * 37) % 64) / 64) * 0.5) continue;
      ink.fillStyle = '#0b0d12';
      ink.fillRect(i % 28, Math.floor(i / 28), 1, 1);
    }
  }

  /** Plays the mission on by the page's step, and gives the soldier's eye. */
  step(ask: MissionAsk, region: Region, damage: FieldDamage): Camera {
    this.who = ask.who;
    if (this.run !== ask.run || !this.sortie) {
      this.run = ask.run;
      damage.reset();
      const planned = planMission(new Ground(region), ask.seed),
        plan = planned.hold ? planned : landAt(planned, ask.landing);
      // The land's own walker, kept out of deep water. shortcut: creatures walk round a wall that has been shot down.
      const met = {
        grade: damage.grade,
        blocked: (x: number, y: number, z: number) => region.height(x, z) < -0.5 || damage.blocked(x, y, z),
      };
      const walk = (from: XZ, to: XZ) => walkEye(met, plan.ground.steep, from, { ...to, y: 0, yaw: 0, pitch: 0 });
      if (plan.hold) this.own = holdView((this.sortie = new Hold(plan, walk, ask.arrival)));
      else this.own = jobsView((this.sortie = new Sortie(plan, walk, ask.arrival)));
      this.damage = damage;
      this.lag = 100;
      this.aim = 0;
      this.bolt = undefined;
    }
    const { sortie } = this,
      { me } = sortie,
      steps = Math.ceil(ask.dt * 60);
    for (let i = 0; i < steps; i++) {
      sortie.step(ask.dt / steps, ask.input);
      if (sortie.shot) this.bolt = { ...sortie.shot, at: sortie.t };
      if (sortie.shot && !sortie.shot.struck) damage.fire(this.eye(), fieldRay(this.eye(), 16, 9), 'shot', sortie.t);
    }
    const ease = 1 - Math.exp(-ask.dt * 14),
      speed = Math.hypot(me.vx, me.vz);
    this.aim += ((ask.input.aim && !sortie.laden && sortie.reload <= 0 ? 1 : 0) - this.aim) * ease;
    this.pace += (Math.min(1, speed / 3.6) - this.pace) * ease;
    this.bob += ask.dt * speed * 2.35;
    this.lag = Math.max(me.hp, this.lag - ask.dt * 40);
    return this.eye(ask.steady);
  }
  private eye(steady = true): Camera {
    const { me, down } = this.sortie!,
      sway = steady ? 0 : Math.sin(this.bob) * this.pace * 0.038,
      y = Math.max(0, this.damage!.grade(me.x, me.z)) + (down > 0 ? 0.5 : eyeHigh + sway);
    return { x: me.x, z: me.z, y, yaw: me.yaw, pitch: me.pitch, fov: 1.04 - this.aim * 0.31 };
  }
  get state(): MissionFrame | undefined {
    const { sortie } = this;
    if (!sortie) return undefined;
    const { me, t, ran, downs, kills, outcome } = sortie,
      frame = { run: this.run, x: me.x, z: me.z, t, ran, downs, kills, outcome };
    return sortie instanceof Hold
      ? {
          ...frame,
          done: [],
          hold: { left: sortie.machine / rules.machine, gates: sortie.doors.map(({ state }) => state) },
        }
      : { ...frame, done: sortie.tasks.map(({ doneAt }) => doneAt) };
  }

  // In the world.

  private cel(kind: Kind, index: number): Picture {
    const key = kind + index;
    let cel = this.cels.get(key);
    if (!cel) {
      const { art, table } = this.sheets[kind],
        { w, h, cols } = table;
      cel = rgba(w, h);
      cel.getContext('2d')!.drawImage(art, -(index % cols) * w, -Math.floor(index / cols) * h);
      this.cels.set(key, cel);
    }
    return cel;
  }
  private creature(g: G, { kind, id, pose, age, t, x, z, yaw, hp }: Creature) {
    const { table } = this.sheets[kind],
      clips = table.clips[id % table.clips.length]!,
      dir = pose === 'walk' ? facing(Math.sin(yaw), -Math.cos(yaw), g.cam.yaw) : 0,
      clip = clips[`${pose}_${dir}`] ?? clips[`${pose}_0`]!,
      loops = pose === 'idle' || pose === 'walk',
      h = enemySize[kind],
      y = this.damage!.grade(x, z),
      wide = kind === 'husk' ? 0.62 : 0.85;
    const on = (u: number, v: number): Point => [x + u, Math.max(0, this.damage!.grade(x + u, z + v)) + 0.05, z + v];
    g.tile(this.shade, on(-wide, -0.42), on(wide, -0.42), on(wide, 0.42), on(-wide, 0.42));
    const cel = this.cel(kind, indexAt(clip, loops ? t * (pose === 'walk' ? standIn.stride * 0.8 : 1) : age));
    g.sprite(cel, x, y - h * Hostiles.foot[kind]!, z, h * Hostiles.aspect[kind]!, h, hp <= 0 ? y + 0.046 : undefined);
  }
  /** Everything of the mission's that stands on the ground. */
  draw(g: G) {
    const { sortie, damage } = this;
    if (!sortie || !damage) return;
    const { t, exit, plan, found, creatures, me } = sortie,
      floor = ({ x, z }: XZ) => Math.max(0, damage.grade(x, z)),
      near = (at: XZ, far = 230) => distance(at, me) < far;
    const box = (at: XZ, u: number, y: number, v: number, size: Point, ink: string) =>
      g.box(at.x + u, floor(at) + y, at.z + v, ...size, ink);
    for (const creature of creatures) if (near(creature, 170)) this.creature(g, creature);
    this.own!.draw({ g, t, floor, near, box });
    for (const spot of plan.extras) {
      if (!near(spot)) continue;
      box(spot, 0, 0.35, 0, [1.1, 0.7, 0.7], '#5d6b4a');
      if (!found.has(spot)) g.glow(spot.x, floor(spot) + 0.9, spot.z, 0.5, tones.extra, 0.6);
    }
    if (near(plan.exit)) {
      const live = exit.state !== 'locked',
        ink = exit.state === 'closing' ? C.gold : live ? C.teal : '#8896a0';
      box(plan.exit, 0, 0.9, 0, [0.5, 1.8, 0.5], '#39454d');
      g.glow(plan.exit.x, floor(plan.exit) + 2, plan.exit.z, 0.8, ink, live ? 0.9 : 0.3);
      for (let i = 0; i < 20; i++) {
        const at = {
          x: plan.exit.x + standIn.ring * Math.sin((i * Math.PI) / 10),
          z: plan.exit.z + standIn.ring * Math.cos((i * Math.PI) / 10),
        };
        box(at, 0, 0.12, 0, [0.3, 0.24, 0.3], '#566570');
        if (live) g.glow(at.x, floor(at) + 0.3, at.z, 0.4, ink, 0.6);
      }
      // Its signal stands over the ground once it is called.
      if (exit.state === 'called' || exit.state === 'closing')
        for (let i = 1; i < 16; i++) g.glow(plan.exit.x, floor(plan.exit) + 2 + i * 2.4, plan.exit.z, 1.1, ink, 0.4);
    }
    this.drawBolt(g, t);
  }
  private drawBolt(g: G, t: number) {
    const { bolt } = this,
      age = bolt ? t - bolt.at : 1;
    if (!bolt || age > 0.13) return;
    const { from, to } = bolt,
      span = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z),
      [sin, cos] = [Math.sin(g.cam.yaw), Math.cos(g.cam.yaw)],
      start = [from.x + cos * 0.22 + sin * 0.7, from.y - 0.17, from.z + sin * 0.22 - cos * 0.7] as const,
      end = [to.x, to.y, to.z] as const,
      along = (part: number): Point => [0, 1, 2].map((i) => start[i]! + (end[i]! - start[i]!) * part) as never,
      head = Math.min(1, (age * 260 + 2) / span),
      tail = Math.max(0, Math.min(head, (age * 260 - 7) / span));
    if (tail < 1) g.rod(along(tail), along(head), 0.022, '#ff9a83', 4);
    if (age < 0.06) g.light(...start, '#ff7657', 1.4, 7);
    if (head === 1) g.glow(...end, bolt.struck ? 0.75 : 0.4, '#ff6d55', 1 - age / 0.13);
  }

  // Over it.

  private hands(steady: boolean): WeaponState {
    const { me, t, reload, rounds, since, hurt, laden, down, hitAt } = this.sortie!,
      gun = guns['Crimson']!,
      action = reload > 0 ? 'reload' : since < gun.interval ? 'fire' : 'idle';
    return {
      ...{ gun: laden || down > 0 ? null : 'Crimson', ammo: rounds, action, steady, tone: 2, hud: true },
      age: action === 'reload' ? gun.reload - reload : action === 'fire' ? since : t,
      ...{ aim: this.aim, walk: this.pace, stepPhase: this.bob / (Math.PI * 2), time: t, yaw: me.yaw },
      sprint: Math.hypot(me.vx, me.vz) > 4.6,
      ...{ hp: me.hp, lagHp: this.lag, stamina: me.stam, tired: me.tired },
      hurt: Math.max(0, 1 - (t - (hurt?.at ?? -9)) / 0.6),
      hit: Math.max(0, 1 - (t - hitAt) / 0.16),
    };
  }
  /** The game's HUD, and what the mission wants of the soldier. */
  hud(g: G, { hud: [w, h], touch, steady, use }: MissionAsk) {
    const { ctx, sortie } = this,
      { canvas } = ctx;
    if (!sortie) return;
    // Whole pixels to each of the HUD's own, as the game's layer has, and the page scales the picture.
    const screen = screenOf({ width: w, height: h, ratio: 1 }),
      e = edges(screen),
      k = Math.max(2, Math.ceil(w / screen.width)),
      [width, height] = [screen.width * k, screen.height * k];
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    const { me, t, notice, exit, hurt, down } = sortie,
      middle = 384 + e.x,
      look = { center: middle, left: 8, right: screen.width - 8, touch };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    if (down > 0) {
      ctx.fillStyle = '#07101ab0';
      ctx.fillRect(0, 0, screen.width, screen.height);
    }
    const mode: InputMode = touch ? 'touch' : 'keys';
    Arms.draw(ctx, this.hands(steady), e, { callsign: this.who, portrait: this.badge, mode });
    this.marks(g, screen.width);
    this.list(e.r + 768);
    drawCompass(ctx, e, me.yaw, this.waypoints());
    if (hurt && t - hurt.at < 0.9) {
      ctx.globalAlpha = 1 - (t - hurt.at) / 0.9;
      const at = hurt.yaw - me.yaw - Math.PI / 2;
      Object.assign(ctx, { strokeStyle: C.warn, lineWidth: 4 });
      ctx.beginPath();
      ctx.arc(middle, 216 + e.y, 58, at - 0.34, at + 0.34);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    const count = this.own!.count();
    if (exit.state === 'called' || exit.state === 'closing') {
      const words = exit.state === 'called' ? 'Transmitter arriving' : 'Get in the circle';
      drawPrompt(ctx, words, { ...look, top: 40 + e.t, size: 14, tone: C.gold, reading: clock(exit.clock) });
    } else if (count)
      drawPrompt(ctx, count.words, { ...look, top: 40 + e.t, size: 14, tone: C.gold, reading: clock(count.seconds) });
    else if (t - notice.at < 4) drawPrompt(ctx, notice.text, { ...look, top: 40 + e.t });
    const offered = sortie.use;
    if (down > 0) drawPrompt(ctx, 'Down', { ...look, top: 230 + e.y, size: 14, tone: C.warn, reading: clock(down) });
    else if (offered)
      drawPrompt(ctx, `${use}   ${offered.text}`, {
        ...{ ...look, top: 300 + e.y, size: 14 },
        ...(offered.seconds > 0.4 && { progress: sortie.hold / offered.seconds }),
      });
  }
  /** Where the soldier is wanted: what the mission still asks, its way out once that is open, and a stop nobody asked
   * for once the soldier is near it. */
  private aims(): Aim[] {
    // A hold's gates are named, so what else it marks is too.
    const { exit, plan, me, found } = this.sortie!,
      named = ({ name }: Spot) => (plan.hold ? { name } : {}),
      extras = plan.extras.filter((spot: Spot) => !found.has(spot) && distance(spot, me) < (plan.hold ? 60 : 120));
    return [
      ...this.own!.aims(),
      ...(exit.state === 'locked' ? [] : [{ at: plan.exit, id: 0, now: true, ...named(plan.exit) }]),
      ...extras.map((at) => ({ at, id: 0, now: false, tone: tones.extra, ...named(at) })),
    ];
  }
  private waypoints() {
    const { me } = this.sortie!;
    return this.aims().map(({ at, id, now }) => ({
      bearing: Math.atan2(at.x - me.x, me.z - at.z),
      ...{ distance: distance(at, me), id, focus: now, progress: 0 },
    }));
  }
  private marks(g: G, wide: number) {
    const { ctx, damage } = this,
      { me } = this.sortie!,
      scale = wide / g.viewport!()[0];
    ctx.textAlign = 'center';
    for (const { at, id, now, tone = now ? tones.now : tones.open, name } of this.aims()) {
      const spot = g.project(at.x, Math.max(0, damage!.grade(at.x, at.z)) + 3.1, at.z),
        far = distance(at, me);
      if (spot.depth < 1 || far < 6) continue;
      const [x, y] = [Math.round(spot.x * scale), Math.round(spot.y * scale)];
      if (x < 8 || x > wide - 8 || y < 44) continue;
      compassPin(ctx, x, y, tone, { id, framed: now });
      const words = `${name ? name + ' ' : ''}${Math.round(far)} m`;
      ctx.font = '10px DM, sans-serif';
      Object.assign(ctx, { strokeStyle: '#07101ad0', lineWidth: 3, lineJoin: 'round' });
      ctx.strokeText(words, x, y + 20);
      ctx.fillStyle = tone;
      ctx.fillText(words, x, y + 20);
    }
  }
  /** What the mission asks, on a plate in the corner the field HUD leaves free. */
  private list(right: number) {
    const { ctx, sortie } = this,
      { exit, plan, me, patches } = sortie!,
      width = 188,
      left = right - width - 13,
      out = exit.state === 'locked' ? 'Locked' : `${Math.round(distance(plan.exit, me))} m`;
    const rows: Row[] = [
      ...this.own!.rows(),
      { id: 0, words: 'Way out', reading: out, tone: exit.state === 'locked' ? C.lip : tones.now },
      { id: -1, words: 'Medpatches', reading: String(patches), tone: C.cloud },
    ];
    const pen = fieldPen(ctx, { glyphs: {} });
    pen.bevel(left, 12, width, rows.length * 16 + 10, 5, C.ink, C.glass, true);
    ctx.textBaseline = 'alphabetic';
    rows.forEach(({ id, words, reading, tone }, i) => {
      const y = 28 + i * 16;
      if (id >= 0) compassPin(ctx, left + 15, y - 4, tone, { id });
      ctx.textAlign = 'left';
      ctx.font = '10px Space, sans-serif';
      ctx.fillStyle = tone === C.lip ? C.blue : C.hot;
      ctx.fillText(words, left + 28, y, width - 82);
      ctx.textAlign = 'right';
      ctx.font = '10px DM, sans-serif';
      ctx.fillStyle = tone === C.lip ? C.blue : tone;
      ctx.fillText(reading, left + width - 9, y);
    });
  }
}
