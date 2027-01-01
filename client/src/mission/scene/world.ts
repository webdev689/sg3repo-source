// The world of a frame (`paint.js` `paintWorld`), drawn through `g` in ChatGPT's order: Raum or the wreck, what
// stands in it, the stores and stains, the hostiles, the particles, the shots and the frag.
import { drawPursuit as drawShiftHunt } from './shiftPredators.ts';
import { fieldIdentity } from '../../platform/uniformIdentity.ts';
import { drawRescueCarry } from '../crew/rescueCarry.ts';
import { drawConduit } from '../wreck/conduit.ts';
import { drawHollow } from '../wreck/hollow.ts';
import { pantherClock } from '../../platform/panthers.ts';
import { sideFrom } from '../field/fronts.ts';
import { wisp } from '../field/paint.ts';
import { drawSoldier, patrolApproach, soldierDirection, surveySoldier } from '../hostiles/soldier.ts';
import { drawAftermath, drawBleeding, followBlood } from '../hostiles/aftermath.ts';
import { surfaceFor } from './trauma.ts';
import { showCondition } from './assaultState.ts';
import { drawAssault } from './assaultFx.ts';
import type { Camera, Point } from '../render/g.ts';
import { inView } from '../render/geometry.ts';
import { compartments } from '../wreck/compartments.ts';
import { echoes } from './echoes.ts';
import { room } from '../wreck/rooms.ts';
import { drawRack } from '../wreck/locker.ts';
import { deckLevel } from '../wreck/incline.ts';
import { contactScene, contactVisible, entryPose } from './scare.ts';
import { fieldBlood, fragment, stagger } from './spatter.ts';
import { drawFlicker } from './flicker.ts';
import { drawShrike } from './shrike.ts';
import type { Run } from '../run.ts';
import { aperture, embers, fieldSupplies } from './stage.ts';
import { Arms, Crew, Raum, Wreck } from './elsewhere.ts';
import { fragBurstFX, fragImpactFX } from './fragFx.ts';
import { infernoBurst } from './inferno.ts';
import { vortex } from './vortex.ts';
import { field, g, outside, outsideView, prefs, profile, run, viewSides } from './frame.ts';
import { drawFinds } from './finds.ts';
import { wayOut } from './missionParts.ts';
import { drawHold } from './holdWorld.ts';
import { drawInteriorNest } from './nests.ts';
import { drawSortie } from './sortieWorld.ts';
import { drawCalled } from './calledVehicles.ts';
import { warmOptics } from './vehicleOpticsCase.ts';
import { drawLine, waiting } from './lineWorld.ts';
import { pressureOf } from '../operations/battleAir.ts';
import { drawConquest } from './conquestWorld.ts';
import { handsOf } from '../squad.ts';
import { drawSquad } from './squadWorld.ts';
import { drawStrikes, ordealOf, swayed } from './strikeScene.ts';

import { guardianClock } from './bulwark.ts';
import { ease, enemySize, hypot, pi, sin } from './shared.ts';
import { drawGuardian } from './guardian.ts';
import { brokenShell, broodNest } from './brood.ts';
import { creature } from './creature.ts';
import { damageAndLight, fallen, floorDamage, inductionPad, warnVolley } from './effects.ts';
import { groundStamp } from './groundStamp.ts';
import { drawLanded } from './landed.ts';
import { floorStamp } from './smoke.ts';
import { fieldDrop, gatlingDrop } from './support.ts';
import { stations } from './stations.ts';
import { drawFieldLoot } from './worldLoot.ts';
import { Vault } from './vault.ts';
import { drawHits } from './shotMarks.ts';
import { drawDestruction } from './destruction.ts';
import { groundDig, bulwarkBase, boots, craterDepth, floorUnder, grade, relief, soil, standing } from './level.ts';
import type { PursuitState } from '../../rules/vehicles.ts';
import { stageOf } from '../../platform/introStage.ts';
import { fragClock } from '../../platform/itemFacts.ts';
import { drawPursuit, chaseAir } from '../vehicles/pursuitWorld.ts';
import { drawAxis } from './axisFilm.ts';
import { DRIVE, GAP } from './departClock.ts';
import { brokenFence, departing } from './departFilm.ts';
import { ringAhead } from './axisStage.ts';
import { drawYard, roadCrew } from './yard.ts';
import { drawRepairs } from './repairSparks.ts';
import { drawDrones } from './drones.ts';

/** The world seen from `c`. */
export function paintWorld(c: Camera) {
  if (field) {
    const eye = swayed(c);
    const view = run.conquest?.theater ? { ...eye, soot: pressureOf(run.conquest) } : eye;
    field.draw(view, run.t, prefs.steady, () => {
      if (run.expedition) {
        drawFinds(run.expedition.finds);
        wayOut(run.expedition.exit, run.t, 0.06);
      }
      drawHold();
      drawSortie();
      const armyTip = drawConquest();
      if (run.front) drawLine(run.front);
      if (run.brought || run.conquest || run.front) drawCalled(armyTip);
      drawRepairs();
      fieldDrop();
      if (run.brought) drawLanded();
      const jets = drawSquad();
      presence(eye, true);
      drawStrikes(jets);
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
        drawYard(departing(run), u >= DRIVE.up);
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
      drawHollow(g, run, prefs.steady, () => Crew.body(fieldIdentity(profile).look));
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
  const mounted = stageOf(s).mounted;
  if (mounted || s === 'depart') {
    // The departure film gives the roof gun time to prepare before control passes to the gunner.
    if (!mounted) warmOptics('panther');
    c.skyTime = run.t;
    g.begin({ ...c, steadyLeaves: prefs.steady, atmosphere: chaseAir(chase.omen ?? 0) }, true);
    const seen = s === 'depart' ? departing(run) : run;
    drawPursuit(g, seen, chase, g.cam, prefs.steady, ringAhead(run.vehicles ?? [], chase, run.t), roadCrew());
    drawHits();
    for (const a of run.fx) fragment(a);
    g.end();
  } else drawAxis(c, chase);
}
/** How far from a soldier his shadow can lie in the view, at Raum's low sun. */
const SHADE = 10;
/** Sample the deck at the height of the room's mark, not the floor of the player. */
function attackFloor(x: number, z: number, feet: number) {
  return field ? floorUnder(x, feet, z) : Math.max(feet, standing(run.ramps, x, z)) - groundDig(x, z, feet);
}

/** A faction's soldier, or his body, where `view` holds him. */
function trooper(
  e: Run['host'][number],
  view: ReturnType<typeof viewSides>,
  patrol?: ReturnType<typeof patrolApproach>,
): Point | undefined {
  // No Lattice emergence. Men enter at full height on the actual ground,
  // with the same foot anchor through a shot, fall and subsequent hits.
  const blood = prefs.blood !== false;
  followBlood(blood, e.rifle?.faction ?? 'Dorset');
  if (blood) drawBleeding(g, e, run.t);
  const { x, z } = patrol ?? e;
  const y = patrol ? relief(x, z) : boots(e);
  if (!inView(view, x, y, z, SHADE)) return;
  if (e.hp <= 0) {
    drawAftermath(g, e, y, soldierDirection(sideFrom(g.cam, x, z), e.rifle?.facing ?? pi), blood);
  } else if (e.rifle) {
    const wounds = blood ? surfaceFor(run.fx)?.wounds.get(e.id)?.sites : undefined;
    const assisted =
      e.status === 'walk' &&
      run.conquest?.theater?.rescues?.some((link) => link.patient === e.id || link.helper === e.id);
    // Use the short, weight-bearing stride for both members of an evacuation.
    return drawSoldier(
      g,
      assisted && !e.limp ? { ...e, limp: true } : e,
      e.rifle,
      run.t,
      y + 0.018,
      prefs.steady,
      wounds,
      patrol,
    );
  }
  return undefined;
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
  const view = viewSides(),
    planes = field && view;
  if (planes) drawDrones(g, run, prefs.steady, planes);
  for (const e of run.host) {
    // The room picks a safe entry lane at activation. Show loose soil only
    // at that final position, never giving away an unused gate before a spawn.
    if (e.kind === 'soldier' && e.appearance < 1 && e.t >= 0 && e.hp > 0) {
      const q = e.appearance;
      const puff = sin(q * pi);
      const x = e.x + (e.id % 2 ? 1 : -1) * q * 0.39;
      g.sprite(wisp(2), x, 0.026 + 0.13 * q + boots(e), e.z, puff * 1.84, puff * 0.55);
    }
    if (e.shrike) {
      if (!contactVisible(e)) continue;
      const damage = ordealOf(e);
      if (damage?.[2] === 0) continue;
      const visible = inView(view, e.x, (e.lift ?? 0) + (e.ordeal?.up ?? 0), e.z, REACHES);
      // A shot can be on screen long before its owner is.
      drawShrike(g, e, prefs.steady, visible, damage);
      continue;
    }
    if (e.limbs || e.guardedUntil || e.ralliedUntil) showCondition(g, e, t, prefs.steady);
    if (e.assault && !e.flicker && e.kind !== 'soldier') drawAssault(g, e, prefs.steady, attackFloor);
    if (e.kind === 'nest') {
      if (field && (!planes || inView(planes, e.x, (e.lift ?? 0) + 0.75, e.z, 2))) drawInteriorNest(e, t);
      continue;
    }
    if (!contactVisible(e) || ordealOf(e)?.[2] === 0) continue;
    if (
      e.pursuit &&
      e.hp > 0 &&
      (!planes ||
        inView(planes, e.x, e.lift ?? 0, e.z, e.kind === 'bulwark' ? 26 : REACHES) ||
        e.roots?.some((root) => inView(planes, root.x, grade(root.x, root.z), root.z, 16)))
    )
      drawShiftHunt(g, e, prefs.steady, grade);
    if (e.flicker) {
      const bore = drawFlicker(g, e, prefs.steady, stagger);
      if (e.assault) drawAssault(g, e, prefs.steady, attackFloor, bore);
      continue;
    }
    if (e.kind === 'soldier') {
      const barrel = trooper(e, view, s === 'emerge' && e.hp > 0 ? patrolApproach(e, u) : undefined);
      if (e.assault) drawAssault(g, e, prefs.steady, attackFloor, barrel);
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
      const [act, age] = guardianClock(e, t);
      if (e.bearing !== undefined) drawGuardian(e, e.bearing, act, age);
      else creature(k, act, age, e.mask, e.x, e.z, bulwarkBase(e));
      if (e.wounds) brokenShell(e, t);
      if (e.hp > 0 && e.volley && (e.wind || (e.status === 'attack' && !e.dealt))) warnVolley(e, e.volley, t);
    } else {
      const high = (e.lift ?? grade(e.x, e.z)) + (e.ordeal?.up ?? 0);
      if (planes && !inView(planes, e.x, high, e.z, REACHES)) continue;
      const pose = entryPose(e, sideFrom(c, e.x, e.z), run);
      creature(k, pose.act, pose.age, e.id, pose.x, e.z, y, pose.dir, e);
    }
  }
  // Those who fight beside the squad are soldiers as the enemy's are.
  for (const e of run.conquest?.friends ?? run.front?.friends ?? []) {
    if (!contactVisible(e)) continue;
    // The authored clutch animation holds the casualty on the ground. Stabilising them releases their own
    // standing rig again, with the same face, uniform and injury settings.
    if (e.hp > 0 && run.front && waiting(run.front, e.id)) {
      const y = boots(e);
      if (inView(view, e.x, y, e.z, SHADE)) {
        const age = 2.7 + (prefs.steady ? 0 : 0.3 * sin(run.t * 2));
        drawAftermath(
          g,
          { ...e, age, fall: 'clutch' },
          y,
          soldierDirection(sideFrom(g.cam, e.x, e.z), e.rifle?.facing ?? pi),
          prefs.blood !== false,
        );
      }
    } else {
      const barrel = trooper(e, view);
      if (e.assault) drawAssault(g, e, prefs.steady, attackFloor, barrel);
    }
  }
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
    const floor = f.out ? floorUnder(x, y, z) : 0;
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
    const clearance = Math.max(0, y - (f.out ? floor : deckLevel(ramps, x, z)));
    groundStamp(blot, x, 0.024 + floor, z, 0.23 + 0.08 * clearance, 0.21 + 0.054 * clearance);
    if (f.kind) Arms.grenadeWorld(g, f, prefs.steady);
    else Arms.fragWorld(g, f, prefs.steady);
    for (const [j, q] of f.hits.entries()) fragImpactFX(q.x, q.y, q.z, run.t - q.born, prefs.steady, f.seed + 11 * j);
  } else if (f.kind === 'inferno') infernoBurst(f, f.age - fragClock.fuse);
  else if (f.kind === 'vortex') vortex(f, f.age - fragClock.fuse);
  else fragBurstFX(f.x, f.y, f.z, f.age - fragClock.fuse, prefs.steady, f.seed, ramps, f.grade);
}
