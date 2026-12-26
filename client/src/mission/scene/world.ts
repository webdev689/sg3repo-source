// The world of a frame (`paint.js` `paintWorld`), drawn through `g` in ChatGPT's order: Raum or the wreck, what
// stands in it, the stores and stains, the hostiles, the particles, the shots and the frag.
import { fieldIdentity } from '../../platform/fieldIdentity.ts';
import { drawRescueCarry } from '../crew/rescueCarry.ts';
import { drawConduit } from '../wreck/conduit.ts';
import { pantherClock } from '../../platform/panthers.ts';
import type { Contact } from '../hostiles/hostiles.ts';
import { wisp } from '../field/paint.ts';
import { drawSoldier, patrolApproach, soldierDirection, surveySoldier } from '../hostiles/soldier.ts';
import { drawAftermath, drawBleeding, followBlood } from '../hostiles/aftermath.ts';
import { surfaceFor } from './trauma.ts';
import type { Camera, Colour, Picture } from '../render/g.ts';
import { basis, inView, modelPlanes, zoom } from '../render/geometry.ts';
import { compartments } from '../wreck/compartments.ts';
import { echoes } from './echoes.ts';
import { room } from '../wreck/rooms.ts';
import { drawRack } from '../wreck/locker.ts';
import { deckLevel } from '../wreck/incline.ts';
import { contactScene, contactVisible, entryPose } from './scare.ts';
import { fieldBlood, fragment, severedPart, stagger } from './spatter.ts';
import { drawFlicker } from './flicker.ts';
import type { Host, Kind, Run } from '../run.ts';
import { aperture, embers, fieldSupplies } from './stage.ts';
import { Arms, Crew, Hostiles, Raum, Wreck } from './elsewhere.ts';
import { fragBurstFX, fragImpactFX } from './fragFx.ts';
import { field, g, outside, outsideView, prefs, profile, run } from './frame.ts';
import { drawHold } from './holdWorld.ts';
import { drawInteriorNest } from './nests.ts';
import { drawSortie } from './sortieWorld.ts';
import { drawCalled } from './calledVehicles.ts';
import { drawConquest } from './conquestWorld.ts';
import { handsOf } from '../squad.ts';
import { drawSquad } from './squadWorld.ts';
import { drawStrikes, ordealOf, swayed } from './strikeScene.ts';

import { bulwarkPose, bulwarkTime, cos, ease, enemySize, fragClock, hypot, pi, sin } from './shared.ts';
import { brokenShell, broodNest } from './brood.ts';
import {
  damageAndLight,
  floorDamage,
  floorStamp,
  groundStamp,
  hashFloat,
  inductionPad,
  fallen,
  warnVolley,
} from './effects.ts';
import { drawLanded } from './landed.ts';
import { fieldDrop, gatlingDrop } from './support.ts';
import { stations } from './stations.ts';
import { drawFieldLoot } from './worldLoot.ts';
import { Vault } from './vault.ts';
import { drawDestruction } from './destruction.ts';
import {
  boots,
  craterDepth,
  footed,
  grade,
  groundDig,
  onRing,
  relief,
  sloping,
  soil,
  standing,
  under,
} from './level.ts';
import type { PursuitState } from '../../rules/vehicles.ts';
import { stageOf } from '../../platform/introStage.ts';
import { drawPursuit, roadAir } from '../vehicles/pursuitWorld.ts';
import { drawAxis } from './axisFilm.ts';
import { DRIVE, GAP } from './departClock.ts';
import { brokenFence, departing } from './departFilm.ts';
import { ringAhead } from './axisStage.ts';
import { drawYard } from './yard.ts';
import { drawRepairs } from './repairSparks.ts';

/** A hostile's sprite of kind `k`, posed `act` at `t`, with its shadow, standing at `x, z` raised by `y`. */
export function creature(
  k: Kind,
  act: string,
  t: number,
  mask: number,
  x: number,
  z: number,
  y = 0,
  dir = 0,
  body?: Host,
) {
  const sliced =
    body?.bladeCut && body.hp <= 0 && act === 'death' && prefs.blood !== false && (k === 'husk' || k === 'skitter')
      ? Hostiles.sever(k, t, mask, g)
      : undefined;
  const a = sliced?.body ?? Hostiles.frame(k, act, t, mask, dir, body ? g : undefined),
    h = enemySize[k];
  const posed = body ? stagger(body, y, a) : { x, y, z, picture: a };
  const thrown = body?.ordeal?.up ?? 0;
  const airborne = body?.contact === 'vent' || body?.contact === 'scout';
  // A scout ducks into the housing beyond its nav centre. Keep the blood
  // reaction relative to the active body and project the shadow on the deck.
  const tuck = body ? x - body.x : 0;
  ({ x, y, z } = posed);
  x += tuck;
  // Nothing is under its feet for one to lie on while it hangs from a lip.
  if (!body?.climb && !(field && body && body.appearance < 1))
    Hostiles.shadow(
      g,
      k,
      x,
      airborne ? 0 : y,
      z,
      h * (1 - 0.42 * ease((airborne ? y : thrown) / 1.75)),
      (act === 'death' || act === 'deathR') && t > (k === 'bulwark' ? bulwarkTime.shoulder : 0.67),
      act,
      t,
      mask,
      sloping(x, z, y),
    );
  // Use the trimmed deck clearance only after emergence. The highest
  // warning rod is 0.117 m above the floor. Walls still depth-test normally.
  const grounded = k === 'bulwark' && act !== 'awaken' && y >= 0;
  if (grounded) bulwarkPads(Hostiles.contactsAt(act, t, mask), a, x, y, z, h);
  // Keep the authored contact pads and pools. Only the body can interrupt
  // the key light, including during a fall or a leap out of a vent.
  y += thrown;
  g.cast(a, x, y - h * (Hostiles.foot[k] || 0), z, h * Hostiles.aspect[k], h);
  g.sprite(
    posed.picture,
    x,
    y - h * (Hostiles.foot[k] || 0),
    z,
    h * Hostiles.aspect[k],
    h,
    grounded ? (field ? footed(x, z, y + 0.125, 1.4) : y + 0.125) : body && !thrown ? under(body, x, z, y) : undefined,
    false,
    body && ordealOf(body),
  );
  if (sliced && body && (k === 'husk' || k === 'skitter')) severedPart(k, body, sliced, posed);
}
// Place each shadow on the deck along the camera ray through its native
// contact. Rasterized rear toes sit higher than the foreclaws in the image.
// Keep that parallax when the player circles the billboard or aims down.
function bulwarkPads(contacts: readonly Contact[], a: Picture, x: number, y: number, z: number, h: number) {
  const eye = g.cam,
    lean = sloping(x, z, y),
    plane = y + 0.059;
  if (eye.y <= plane) return;
  const scale = h / a.height,
    rx = cos(eye.yaw),
    rz = sin(eye.yaw);
  const edge = a.height * (1 - Hostiles.foot.bulwark);
  const ink = floorStamp('bulwarkPads', 28, 14, (b) => {
    // The material uses an alpha cutout. A fixed dither avoids a stipple
    // pattern changing each frame. Every pad shares this one GPU batch.
    for (let j = 0; j < 14; j++)
      for (let i = 0; i < 28; i++) {
        const d = ((i - 13.5) / 14) ** 2 + ((j - 6.5) / 7) ** 2;
        if (d > 0.39 + 0.61 * hashFloat(j * 28 + i + 93)) continue;
        b.fillStyle = d < 0.24 ? '#05050b' : d < 0.52 ? '#090911' : '#10111a';
        b.fillRect(i, j, 1, 1);
      }
  });
  for (const [cx, cy, load, radius] of contacts) {
    if (load < 0.04) continue;
    const half = (radius + 1) * (0.45 + 0.55 * load),
      rise = (1.16 + radius * 0.133) * (0.42 + 0.58 * load);
    const corner = (u: number, v: number): [number, number, number] => {
      const along = (cx + 0.5 - a.width * 0.5 + u * half) * scale;
      const py = y + (edge - cy - 0.5 - v * rise) * scale;
      const t = (eye.y - plane) / (eye.y - py);
      const [px, pz] = [eye.x + (x + rx * along - eye.x) * t, eye.z + (z + rz * along - eye.z) * t];
      return [px, plane + (lean?.(px, pz) ?? 0), pz];
    };
    g.tile(ink, corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1));
  }
}
/** A ring of rods of radius `r` at height `y`, `n` segments of width `w`, the share `amt` of the way round. */
export function ring(x: number, y: number, z: number, r: number, col: Colour, n = 30, w = 0.02, amt = 1) {
  for (let i = 0; i < n * amt; i++) {
    const p = (i * pi * 2) / n,
      q = ((i + 0.93) * pi * 2) / n;
    g.rod([x + cos(p) * r, y, z + sin(p) * r], [x + cos(q) * r, y, z + sin(q) * r], w, col, 4);
  }
}
/** The world seen from `c`. */
export function paintWorld(c: Camera) {
  if (field) {
    const eye = swayed(c);
    field.draw(eye, run.t, prefs.steady, () => {
      drawHold();
      drawSortie();
      drawConquest();
      if (run.brought) drawCalled();
      drawRepairs();
      fieldDrop();
      if (run.brought) drawLanded();
      drawSquad();
      presence(eye, true);
      drawStrikes();
    });
    return;
  }
  if (run.pursuit) return road(c, run.pursuit);
  const { step: s, t, age: u } = run;
  const exterior = s === 'survey' || outside();
  c.skyTime = s === 'survey' ? u : t;
  c.steadyLeaves = prefs.steady;
  g.begin(c, exterior);
  if (exterior) {
    const time = s === 'survey' ? u : t;
    Raum.draw(
      g,
      time,
      s === 'strafe' ? u : s === 'repair' || s === 'depart' ? 7 : -1,
      run.craters,
      craterDepth,
      run.fletcher,
      prefs.steady,
      s === 'survey' ? undefined : pantherClock(s, u),
      s === 'depart' && u >= DRIVE.breaks ? GAP.bay : undefined,
      run.cover,
    );
    if (s === 'survey') {
      for (let j = 0; j < 14; j++) {
        const across = j < 8;
        const x = across ? -25 + (j % 4) * 2.7 + u * 1.15 : 11 + (j - 9) * 2.2;
        const z = across ? -117.7 - Math.floor(j / 4) * 5 - (j % 2) * 2.1 : -150 + u * 1.15 - (j % 2) * 2.25;
        const y = Raum.height(x, z);
        surveySoldier(g, x, y + 0.018, z, across ? pi / 2 : pi, u, j);
      }
    } else {
      inductionPad(t);
      fieldDrop();
      if (s === 'depart') {
        drawYard(departing(run));
        brokenFence(u);
      } else drawYard(run);
    }
  } else {
    if (profile.drill || s === 'meeting') Wreck.draw(g, t, [], prefs.steady, []);
    else {
      Wreck.ship(g, t, run.walls, prefs.steady, run.ramps, run.furthestZ, run.bridge, !!run.rack);
      if (c.z > 391) {
        drawConduit(g, run, prefs.steady);
        drawRescueCarry(g, run, fieldIdentity(profile).look, outsideView);
      }
      compartments(g, run, prefs.steady);
      echoes(g, run, prefs.steady);
      if (c.z > 249 && c.z < 337) {
        if (run.rack) drawRack(g, Arms, run.rack, run, prefs.steady);
        contactScene(room(g, 300), run, prefs.steady);
      }
    }
    if (c.z < -43) aperture();
    if (['descent', 'wake', 'create'].includes(s) || (s === 'eyes' && u < 0.94)) {
      const a = Crew.body(
        fieldIdentity(profile).look,
        s === 'descent' ? 0 : s === 'wake' ? u : t,
        s === 'descent' || s === 'wake' ? 'rise' : 'idle',
      );
      g.dirty(a);
      g.contact(0, 0.018, 430, 0.54, 0.29);
      g.cast(a, 0, 0, 430, 1.47, 1.96);
      g.sprite(a, 0, 0, 430, 1.47, 1.96);
    } else {
      if (s === 'search' && !run.rack && Math.abs(c.z - 294) < 32)
        Arms.pickup(g, run.armory?.foundry ?? (profile.starter || 'Crimson'), 0, 0, 294, t, 1, run.armory);
      if (s === 'heavy' || s === 'inbound') gatlingDrop();
      // A player carrying the Gatling may still retrace the wreck before crossing the vault seal.
      if (!profile.drill && (s === 'breach' || s === 'survivors' || s === 'vault')) fallen(t);
    }
  }
  if (s !== 'survey') drawDestruction(exterior, t);
  stations(g, run, prefs.steady);
  if (s !== 'survey') fieldSupplies(t, c, exterior);
  presence(c, exterior);
  if (s !== 'survey') embers(t, c, exterior);
  g.end();
}
/** The road beyond the yard: the chase down it, then the second ring and what comes over it. */
function road(c: Camera, chase: PursuitState) {
  const { step: s } = run;
  if (stageOf(s).mounted || s === 'depart') {
    c.skyTime = run.t;
    g.begin({ ...c, steadyLeaves: prefs.steady, atmosphere: roadAir() }, true);
    const seen = s === 'depart' ? departing(run) : run;
    drawPursuit(g, seen, chase, g.cam, prefs.steady, ringAhead(run.vehicles ?? [], chase, run.t));
    for (const a of run.fx) fragment(a);
    g.end();
  } else drawAxis(c, chase);
}
/** The sides of the view in this frame: a picture outside them is not painted at all. */
const sides = () => modelPlanes(g.cam, basis(g.cam), ...zoom(...(g.viewport?.() ?? [768, 432])));
/** How far from a soldier his shadow can lie in the view, at Raum's low sun. */
const SHADE = 10;
/** A faction's soldier, or his body, where `view` holds him. */
function trooper(e: Run['host'][number], view: ReturnType<typeof sides>, patrol?: ReturnType<typeof patrolApproach>) {
  // No Lattice emergence. Men enter at full height on the actual ground,
  // with the same foot anchor through a shot, fall and subsequent hits.
  const blood = prefs.blood !== false;
  followBlood(blood, e.rifle?.faction ?? 'Dorset');
  if (blood) drawBleeding(g, e, run.t);
  const { x, z } = patrol ?? e;
  const y = patrol ? relief(x, z) : boots(e);
  if (!inView(view, x, y, z, SHADE)) return;
  if (e.hp <= 0) {
    drawAftermath(g, e, y, soldierDirection(g.cam.yaw, e.rifle?.facing ?? pi), blood);
  } else if (e.rifle) {
    const wounds = blood ? surfaceFor(run.fx)?.wounds.get(e.id)?.sites : undefined;
    drawSoldier(g, e, e.rifle, run.t, y + 0.018, prefs.steady, wounds, patrol);
  }
}
/** How far from where a Husk or a Skitterling stands anything of it is drawn, its blood on the ground included. */
const REACHES = 4;
/** What is on the ground seen from `c`, wherever it is: the stains, the loot, the creatures, the shots and the frag. */
function presence(c: Camera, exterior: boolean) {
  const { step: s, t, age: u } = run;
  floorDamage();
  fieldBlood();
  if (run.loot?.drops.length) {
    const surface = exterior ? soil : (x: number, z: number) => standing(run.ramps, x, z);
    drawFieldLoot(g, run.loot.drops, t, prefs.steady, surface);
  }
  if (['survivors', 'vault', 'awaken'].includes(s) && c.z < -35) Vault.reveal(s === 'awaken' ? u : 0, s !== 'awaken');
  for (const pod of run.brood) broodNest(pod, t);
  // A mission's bodies cast no shadow but the one at their feet, so of its horde only those in view are drawn: the
  // pose of each one drawn is painted anew most frames.
  const view = sides(),
    planes = field && view;
  for (const e of run.host) {
    // The room picks a safe entry lane at activation. Show loose soil only
    // at that final position, never giving away an unused gate before a spawn.
    if (e.kind === 'soldier' && e.appearance < 1 && e.t >= 0 && e.hp > 0) {
      const q = e.appearance;
      const puff = sin(q * pi);
      const x = e.x + (e.id % 2 ? 1 : -1) * q * 0.39;
      g.sprite(wisp(2), x, 0.026 + 0.13 * q + boots(e), e.z, puff * 1.84, puff * 0.55);
    }
    if (e.kind === 'nest') {
      if (field && (!planes || inView(planes, e.x, (e.lift ?? 0) + 0.75, e.z, 2))) drawInteriorNest(e, t);
      continue;
    }
    if (!contactVisible(e) || ordealOf(e)?.[2] === 0) continue;
    if (e.flicker) {
      drawFlicker(g, e, prefs.steady, stagger);
      continue;
    }
    if (e.kind === 'soldier') {
      trooper(e, view, s === 'emerge' && e.hp > 0 ? patrolApproach(e, u) : undefined);
      continue;
    }
    const k = e.kind,
      y =
        (e.lift ?? 0) -
        (e.contact ? 0 : (1 - ease(e.appearance)) * enemySize[k] * 0.85) -
        (e.sunk ?? 0) * enemySize[k] * 0.45 -
        (exterior ? groundDig(e.x, e.z, e.lift ?? 0) : 0);
    if (k === 'bulwark') {
      if (s === 'awaken') continue;
      const [act, age] = bulwarkPose(e, t);
      creature(k, act, age, e.mask, e.x, e.z, y);
      if (e.wounds) brokenShell(e, t);
      if (e.hp > 0 && e.volley && (e.wind || (e.status === 'attack' && !e.dealt))) warnVolley(e, e.volley, t);
    } else {
      const high = (e.lift ?? grade(e.x, e.z)) + (e.ordeal?.up ?? 0);
      if (planes && !inView(planes, e.x, high, e.z, REACHES)) continue;
      const pose = entryPose(e, c.yaw, run);
      creature(k, pose.act, pose.age, e.id, pose.x, e.z, y, pose.dir, e);
    }
  }
  // Those who fight beside the squad are soldiers as the enemy's are.
  for (const e of run.conquest?.friends ?? []) if (contactVisible(e)) trooper(e, view);
  for (const a of run.fx) fragment(a);
  damageAndLight();
  for (const { frag } of handsOf(run)) if (frag) thrownFrag(frag);
}

/** A Frag in the air or bursting, whoever threw it. */
function thrownFrag(f: NonNullable<Run['frag']>) {
  // The drill's floor is level at 0, as its walls are drawn: the wreck's ramps are not under it.
  const ramps = profile.drill ? [] : run.ramps;
  if (f.age < fragClock.fuse) {
    const { x, y, z } = f;
    const floor = f.out ? (onRing(x, z) ? 0.141 : 0.024 + relief(x, z)) : 0.024;
    const blot = floorStamp('fragshade', 32, 32, (b) => {
      for (let j = 1; j < 32; j++)
        for (let i = 1; i < 32; i++) {
          const h = hypot(i - 16, j - 16);
          if (h < 10 || (h < 15 && (i + j) % 2)) {
            b.fillStyle = '#0b1118';
            b.fillRect(i, j, 1, 1);
          }
        }
    });
    const clearance = Math.max(0, y - (f.out ? grade(x, z) : deckLevel(ramps, x, z)));
    groundStamp(blot, x, floor, z, 0.23 + 0.08 * clearance, 0.21 + 0.054 * clearance);
    Arms.fragWorld(g, f, prefs.steady);
    for (const [j, q] of f.hits.entries()) fragImpactFX(q.x, q.y, q.z, run.t - q.born, prefs.steady, f.seed + 11 * j);
  } else fragBurstFX(f.x, f.y, f.z, f.age - fragClock.fuse, prefs.steady, f.seed, ramps);
}
