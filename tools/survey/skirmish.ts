// Juniper lighting deployment. A local Conquest replay with the mission’s Rust
// Army, crew, weapon and damage rules. Local +z here is north, -z in the mission.
import { takeOut, type HandsOver } from '../../shared/doors.ts';
import { guns } from '../../client/src/mission/arms/guns.ts';
import { Bytes, pitch } from '../../client/src/mission/operations/missionGround.ts';

export const circuit = { x: 5, z: 25, lift: 0.8, width: 0.73, height: 1.62, depth: 0.99 };
export interface Player {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  fire: boolean;
}
export interface Unit {
  id: number;
  kind: 'rifle' | 'panther' | 'meerkat';
  team: 0 | 1;
  x: number;
  z: number;
  yaw: number;
  aim: number;
  pitch: number;
  speed: number;
  travel: number;
  steer: number;
  left: number;
  right: number;
  roll: number;
  slope: number;
  hp: number;
  maxHp: number;
  fired: number;
  struck: number;
  flash: number;
  death: number;
}
export interface Shot {
  id: number;
  owner: number;
  kind: Unit['kind'];
  team: Unit['team'];
  x: number;
  y: number;
  z: number;
  u: number;
  v: number;
  w: number;
  pitch: number;
  yaw: number;
  age: number;
}
export interface Impact {
  id: number;
  x: number;
  y: number;
  z: number;
  age: number;
  kind: 'spark' | 'blast' | 'wreck' | 'blood' | 'cut';
  radius: number;
}
interface Door extends HandsOver {
  reserve(length: number): number;
  mission_make(this: void, address: number, length: number): number;
  mission_deploy(
    land: number,
    length: number,
    orders: number,
    orderLength: number,
    kits: number,
    kitLength: number,
  ): number;
  mission_events(): bigint;
  survey_fight(x: number, z: number, yaw: number, pitch: number, fire: number, ticks: number): bigint;
}
type Grade = (x: number, z: number) => number;
type Ray = [number, number, number];
interface Shell {
  from: Ray;
  to: Ray;
  born: number;
  lands: number;
}

// The mission's shell packet has a launch point and clock but no shooter id.
// Opposing guns can fire on one tick. Resolve from the muzzle in mission space.
export function shellOwner(hulls: number[][], shell: Pick<Shell, 'from' | 'born'>) {
  let owner: number | undefined;
  let best = Infinity;
  for (const row of hulls) {
    if (!row[20] || Math.abs(row[9]! - shell.born) >= 1e-5) continue;
    const d = (row[11]! - shell.from[0]) ** 2 + (row[12]! - shell.from[1]) ** 2 + (row[13]! - shell.from[2]) ** 2;
    if (d < best) {
      owner = row[0];
      best = d;
    }
  }
  return owner;
}

interface Snapshot {
  time: number;
  hp: number;
  kills: number;
  dead: boolean;
  act: number;
  action: string;
  ammo: number;
  trace?: [number, number, number, number, number, number];
  troops: number[][];
  hulls: number[][];
  shells: Shell[];
}

// Same Land and Conquest formats as walkGround and conquestGround. Survey only the road,
// the shoulders and two aprons. Both live AI and the presentation see the same grade.
function deploy(door: Door, seed: number, grade: Grade) {
  function lend(bytes: Uint8Array, run: (ptr: number, len: number) => number) {
    const ptr = door.reserve(bytes.length);
    try {
      new Uint8Array(door.memory.buffer, ptr, bytes.length).set(bytes);
      return run(ptr, bytes.length);
    } finally {
      door.release(ptr, bytes.length);
    }
  }
  if (lend(new TextEncoder().encode(JSON.stringify({ seed, options: { story: true } })), door.mission_make) !== 0)
    throw Error('Unable to start Juniper');
  const land = new Bytes(),
    across = 21,
    along = 65;
  land.whole(2).metres(-20, -90, pitch).whole(across, along);
  function sample(i: number) {
    return [-20 + (i % across) * pitch, 90 - Math.floor(i / across) * pitch] as const;
  }
  for (let i = 0; i < across * along; i++) land.centimetres(grade(...sample(i)));
  for (let i = 0; i < across * along; i++) {
    const [x] = sample(i);
    land.byte(Math.abs(x) > 8 ? 1 : Math.abs(x) <= 5 ? 2 : 0);
  }
  land.whole(4);
  for (const [i, span] of [82, 9, 28, 9].entries()) land.turn((i * Math.PI) / 2).metres(span);
  // The roadside breaker is a solid, targetable object. A shot clipping the shell
  // trips the feed without erasing the cabinet itself.
  land
    .whole(2)
    .whole(0)
    .metres(
      circuit.x,
      grade(circuit.x, circuit.z) + circuit.lift,
      -circuit.z,
      circuit.width,
      circuit.height,
      circuit.depth,
    )
    .turn(0);
  land
    .whole(0)
    .metres(9, grade(9, 25) + 2, -25, 6, 4, 8)
    .turn(0)
    .whole(0);
  const orders = new Bytes();
  orders
    .whole(3, seed, 20, 1, 3, 0, 1, 0)
    .metres(0, 0)
    .turn(0)
    .metres(0, 16)
    .whole(3)
    .metres(0, 3)
    .whole(1)
    .metres(0, -25)
    .whole(0)
    .metres(0, -54)
    .whole(2)
    .whole(2)
    .metres(0, 16)
    .metres(0, -69)
    .finds([]);
  const result = lend(land.done(), (ptr, len) =>
    lend(orders.done(), (ord, size) =>
      lend(new Uint8Array(), (kit, n) => door.mission_deploy(ptr, len, ord, size, kit, n)),
    ),
  );
  if (result !== 0) throw Error('Juniper deployment rejected by the mission (' + result + ')');
}

export function skirmish(seed: number, grade: Grade, mission: WebAssembly.Module) {
  const door = new WebAssembly.Instance(mission, {}).exports as unknown as Door;
  deploy(door, seed, grade);
  const read = new TextDecoder();
  const units: Unit[] = [];
  const shots: Shot[] = [];
  const impacts: Impact[] = [];
  const roster = new Map<number, Unit>();
  const present = new Set<number>();
  let next = 0,
    lastShot = -1,
    owed = 0;
  const sim = {
    grade,
    units,
    shots,
    impacts,
    power: true,
    time: 0,
    hp: 100,
    hits: 0,
    kills: 0,
    fired: 0,
    hurt: -1,
    down: 0,
    dead: false,
    reload: 0,
    ammo: guns.Dorset!.mag,
    step,
  };
  const pad = grade(circuit.x, circuit.z);
  // Burst damage reaches the cabinet even when the point of impact is on a nearby
  // hull. A direct strike must actually clip its shell. Blood never trips the feed.
  function impact(kind: Impact['kind'], x: number, y: number, z: number, radius: number) {
    impacts.push({ kind, x, y, z, radius, id: ++next, age: 0 });
    if (!sim.power || kind === 'blood') return;
    const reach = kind === 'spark' ? 0.025 : radius;
    const dx = Math.max(0, Math.abs(x - circuit.x) - circuit.width / 2);
    const dy = Math.max(0, Math.abs(y - pad - circuit.lift) - circuit.height / 2);
    const dz = Math.max(0, Math.abs(z - circuit.z) - circuit.depth / 2);
    if (dx * dx + dy * dy + dz * dz <= reach * reach) {
      sim.power = false;
      impacts.push({ kind: 'cut', x: circuit.x, y: pad + 1.3, z: circuit.z, radius: 1.6, id: ++next, age: 0 });
    }
  }
  function ray(
    owner: number,
    kind: Unit['kind'],
    team: Unit['team'],
    u: number,
    v: number,
    w: number,
    x: number,
    y: number,
    z: number,
    age: number,
  ) {
    shots.push({
      id: ++next,
      owner,
      kind,
      team,
      x,
      y,
      z,
      u,
      v,
      w,
      age,
      yaw: Math.atan2(x - u, z - w),
      pitch: Math.atan2(y - v, Math.hypot(x - u, z - w)),
    });
  }
  function project(row: number[], elapsed: number, wheels?: number[]) {
    const hull = wheels !== undefined;
    if (!hull && row[4]! <= 0 && row[18]! > 2.9) return;
    const id = row[0]!,
      team = row[1] as Unit['team'],
      x = row[2]!,
      z = -row[3]!,
      hp = row[4]!,
      travel = row[8]!,
      fired = row[9]!;
    const kind = hull ? (row[20] ? 'meerkat' : 'panther') : 'rifle';
    present.add(id);
    let actor = roster.get(id);
    if (!actor) {
      actor = {
        id,
        kind,
        team,
        x,
        z,
        steer: 0,
        left: 0,
        right: 0,
        roll: 0,
        slope: 0,
        yaw: 0,
        aim: 0,
        pitch: 0,
        speed: 0,
        travel,
        hp,
        maxHp: row[5]!,
        fired: -1,
        struck: -1,
        flash: 0,
        death: -1,
      };
      units.push(actor);
      roster.set(id, actor);
    }
    if (hp < actor.hp) {
      actor.struck = sim.time;
      if (!hull) impact('blood', x, grade(x, z) + 1.1, z, 0.35);
    }
    if (hp <= 0 && actor.death < 0) {
      actor.death = hull && row[18]! >= 0 ? row[18]! : sim.time;
      if (hull) impact('wreck', x, grade(x, z) + 0.8, z, kind === 'meerkat' ? 5.5 : 4.3);
    }
    if (hp > 0) actor.death = -1;
    if (fired > actor.fired && kind !== 'meerkat' && sim.time - fired < 0.25) {
      ray(id, kind, team, row[11]!, row[12]!, -row[13]!, row[14]!, row[15]!, -row[16]!, sim.time - fired);
      if (!hull && row[17] === 1) impact('spark', row[14]!, row[15]!, -row[16]!, 0.2);
    }
    actor.x = x;
    actor.z = z;
    actor.hp = hp;
    actor.speed = hull ? row[19]! : elapsed > 0 ? Math.abs(hp > 0 ? travel - actor.travel : 0) / elapsed : actor.speed;
    // Infantry rows encode gun facing, then stride heading. Hulls encode body, then turret.
    actor.yaw = hull ? row[6]! : row[7]!;
    if (hull) {
      actor.steer = wheels[0]!;
      actor.left = wheels[1]!;
      actor.right = wheels[2]!;
      actor.roll = wheels[3]!;
      actor.slope = wheels[4]!;
    }
    actor.aim = hull ? row[7]! : row[6]!;
    actor.pitch = hull ? row[17]! : 0;
    actor.travel = travel;
    actor.fired = fired;
    actor.flash = Math.max(0, (kind === 'meerkat' ? 0.19 : 0.095) - (sim.time - fired));
  }

  function step(dt: number, player: Player) {
    if (sim.dead) return;
    owed += Math.max(0, Math.min(0.2, dt)) * 60;
    const ticks = Math.floor(owed + 1e-8);
    owed -= ticks;
    // A snapshot contains only the latest trace. Resolve every mission tick so
    // catch-up cannot replay expired tracers or shift their contact times.
    for (let i = 0; i < ticks && !sim.dead; i++) tick(player);
  }

  function tick(player: Player) {
    const packed = door.survey_fight(player.x, -player.z, player.yaw, player.pitch, +player.fire, 1);
    if (!packed) throw Error('Lost the Juniper deployment');
    const [snapshot, drives] = JSON.parse(read.decode(takeOut(door, packed))) as [Snapshot, number[][]];
    if (snapshot.hulls.length !== drives.length) throw Error('Incomplete vehicle telemetry in Juniper');
    const events = JSON.parse(read.decode(takeOut(door, door.mission_events()))) as {
      kind: string;
      color?: string;
      x: number;
      y: number;
      z: number;
    }[];
    const elapsed = snapshot.time - sim.time;
    sim.time = snapshot.time;
    for (const shot of shots) shot.age += elapsed;
    for (let i = shots.length - 1; i >= 0; i--)
      if (shots[i]!.kind === 'meerkat' || shots[i]!.age > 0.15) shots.splice(i, 1);
    for (const mark of impacts) mark.age += elapsed;
    while (impacts.length && (impacts[0]!.age > 3.3 || impacts.length > 96)) impacts.shift();
    sim.kills = snapshot.kills;
    sim.ammo = snapshot.ammo;
    sim.reload = snapshot.action === 'reload' ? Math.max(0, guns.Dorset!.reload - snapshot.act) : 0;
    if (snapshot.hp < sim.hp) sim.hurt = sim.time;
    sim.hp = snapshot.hp;
    sim.dead = snapshot.dead;
    sim.down = snapshot.dead || snapshot.hp <= 0 ? 1 : 0;
    present.clear();
    for (const row of snapshot.troops) project(row, elapsed);
    for (const [index, row] of snapshot.hulls.entries()) project(row, elapsed, drives[index]);
    for (let i = units.length - 1; i >= 0; i--) {
      const actor = units[i]!;
      // A survivor removed by the mission cannot stay on screen. A destroyed hull
      // keeps its last pose as scenery when the army clears its collision.
      if (actor.death < 0 ? !present.has(actor.id) : sim.time - actor.death > (actor.kind === 'rifle' ? 3 : 120)) {
        roster.delete(actor.id);
        units.splice(i, 1);
      }
    }
    for (const shell of snapshot.shells) {
      const owner = shellOwner(snapshot.hulls, shell);
      const unit = owner === undefined ? undefined : roster.get(owner);
      if (!unit) continue;
      const age = sim.time - shell.born;
      const pos = (i: number, prev = 0) =>
        shell.from[i]! + ((shell.to[i]! - shell.from[i]!) * Math.max(0, age - prev)) / (shell.lands - shell.born);
      ray(unit.id, 'meerkat', unit.team, pos(0, 0.08), pos(1, 0.08), -pos(2, 0.08), pos(0), pos(1), -pos(2), age);
    }
    for (const event of events) {
      if (event.kind === 'damage') sim.hits++;
      // The Panther's finite tracer also exists for a clean miss. Only its solid
      // contact produces this burst in crew.rs.
      if (event.kind === 'burst' && event.color === '#c7a884') impact('spark', event.x, event.y, -event.z, 0.38);
      if (event.kind === 'burst' && event.color === '#ffb054') impact('blast', event.x, event.y, -event.z, 5.5);
    }
    if (snapshot.trace && snapshot.trace[3] > lastShot) {
      const [x, y, z, at, hit, organic] = snapshot.trace;
      lastShot = at;
      sim.fired++;
      ray(0, 'rifle', 0, player.x, player.y - 0.09, player.z, x, y, -z, sim.time - at);
      if (hit) impact(organic ? 'blood' : 'spark', x, y, -z, 0.3);
    }
  }
  return sim;
}
export type Skirmish = ReturnType<typeof skirmish>;
