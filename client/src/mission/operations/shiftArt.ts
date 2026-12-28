// Drawn between the field's begin and the ordinary soldier, find and pad calls. Panel caches key on
// the planet, seed and local state, so an opening barrier never rebuilds either adjacent room.
import type { ExpeditionState } from '../../rules/operation.ts';
import type { Camera, FieldG, G } from '../render/g.ts';
import { screenId } from './expeditionGround.ts';
import type { FieldWear } from './fieldDamage.ts';
import type { ExpeditionPlan } from './expeditionPlan.ts';
import { random } from './land.ts';
import { deck, pair, wallKit } from './shiftKit.ts';
import { landmark, transit } from './shiftLandmark.ts';
import { movingWorks, worksHall } from './shiftWorksHall.ts';
import { streetFront } from './shiftStreet.ts';
import { reflected, bootTrail, baseShadow } from './shiftContact.ts';
import { drawContract } from './shiftContractArt.ts';
import { wells } from './shiftLookthrough.ts';
import { lightWell } from './shiftWell.ts';
import { bulkhead, observation, crown, shell, slabs } from './shiftHull.ts';
import { sunPass, admit, aperture, projectLight, lighting } from './shiftDaylight.ts';
import { running } from './shiftFrames.ts';
import { drift, frozen } from './shiftReveal.ts';
import { overhead, weather } from './shiftVistas.ts';
import { onDeck, incline } from './shiftGrades.ts';
import { elevation } from './shiftStrata.ts';
import { passage, passageFace, jamb } from './shiftPassage.ts';
import { outsideWalk, perimeter, spanLife } from './shiftSpan.ts';
import { sightlines } from './shiftView.ts';
import { cacheCover } from './shiftStorage.ts';
import { bands, leftBehind } from './shiftAftermath.ts';
import { stores } from './shiftStores.ts';
import { movingFittings, storeFittings } from './shiftFittings.ts';
import { pier, spans } from './shiftPiers.ts';
import { freightCar, upperWorks } from './shiftWalkways.ts';
import { liftBay, liftLights } from './shiftLifts.ts';
import { failure, fittings, rescue, seep, outage } from './shiftFailures.ts';
import { traces } from './shiftTraces.ts';
import { dressing, life } from './shiftLife.ts';
import { discovered } from './shiftService.ts';
import { signals } from './shiftEgress.ts';
import { burst, ravagerTrace } from './shiftBreach.ts';
import { doors, work } from './shiftWorks.ts';
import { drawReturn } from './shiftReturnLine.ts';
import { shutter } from './shiftDoors.ts';

function motes(g: G, cam: Camera, plan: ExpeditionPlan, t: number) {
  const dust = weather(plan)[2];
  const fall = frozen(plan);
  // Dust never follows the camera. A fixed cell keeps the same airborne particles at tile boundaries.
  const size = 8,
    cx = Math.floor(cam.x / size),
    cz = Math.floor(cam.z / size);
  for (let i = cx - 1; i <= cx + 1; i++)
    for (let j = cz - 1; j <= cz + 1; j++) {
      const r = random(plan.seed + i * 917 + j * 73);
      for (let n = 0; n < 15; n++) {
        const x = (i + r()) * size + 0.162 * Math.sin(n * 5 + t * 0.4);
        const drift = (r() * 5 + t * (fall ? 0.31 : 0.051 + 0.021 * r())) % 5;
        const y = deck + 0.12 + (fall ? 5 - drift : drift);
        const z = (j + r()) * size + 0.23 * Math.cos(i * n + t * 0.48);
        const distance = Math.hypot(x - cam.x, z - cam.z);
        // Keep both ends of the fade within the loaded cell ring, including the lateral drift.
        const fade = Math.min(1, (distance - 0.83) * 1.6, (size - 0.26 - distance) * 0.52, drift * 3, (5 - drift) * 3);
        const radius = (0.012 + r() * 0.014) * fade;
        if (radius < 0.0001) continue;
        g.box(x, y, z, radius, radius, radius, dust);
      }
    }
}

export function drawShift(
  view: FieldG,
  cam: Camera,
  plan: ExpeditionPlan,
  state: ExpeditionState,
  steady: boolean,
  wear?: FieldWear,
  lamp = true,
) {
  const lamps = lighting(view, cam, weather(plan)[1], plan.seed >= 109 ? (lamp ? 1 : 0) : undefined);
  const g = onDeck(view, plan, lamps.collect);
  const { site, rooms, seed } = plan,
    t = steady ? 0 : state.t;
  const revision = [site, seed, plan.level, plan.province.id, plan.at].join('/');
  const lights: Float32Array[] = [];
  const closure = shutter(plan, state, steady);
  const service = plan.halls.find((h) => h.service);
  if (service) discovered(service, cam);
  const visible = sightlines(cam, plan, state, view.viewport?.(), closure?.door);
  for (const [index, well] of wells(plan).entries()) {
    if (!visible.rooms.has(well.a) && !visible.rooms.has(well.b)) continue;
    g.cache(
      index ? 'shift/well/' + index : 'shift/well',
      () => lightWell(bulkhead(g, rooms[well.a]!, well.near), well, plan),
      revision,
      'visible',
    );
  }
  for (const r of rooms) {
    const { id, x, z, w, d, h } = r;
    const shown = visible.rooms.has(id);
    if (!shown && !visible.warmRooms.has(id)) continue;
    const bay = observation(view, r, plan);
    const lost =
      wear && r.role === 'box'
        ? r.cover.reduce((mask, _, i) => (wear.hp(screenId(id, i)) === 0 ? mask | (1 << i) : mask), 0)
        : 0;
    g.cache(
      'shift/room/' + id,
      () => {
        const bounced = reflected(g, r, plan);
        const kit = wallKit(bounced, x, z);
        slabs(kit, w, d, h, plan, id);
        overhead(kit, plan, r);
        shell(bounced, r, plan, bay);
        crown(bounced, r, site, seed + id);
        dressing(bounced, r, site, seed + id);
        leftBehind(bounced, r, plan);
        traces(bounced, r, plan);
        storeFittings(bounced, r, plan);
        rescue(g, r, plan);
        fittings(kit, r, plan);
        liftBay(g, r, plan);
        spans(g, r, plan);
        upperWorks(g, r, plan);
        landmark(kit, r, plan);
        if (r.landmark) worksHall(kit, r, plan);
        const marked = r.role === 'box' ? cacheCover(plan) : -1;
        for (const [i, cover] of r.cover.entries()) {
          if (lost & (1 << i)) continue;
          if (seed >= 109) baseShadow(g, cover.x, cover.z, cover.w, cover.d);
          if (r.landmark === 'street') streetFront(g, cover, i, seed);
          else if (cover.pier) pier(g, cover, r, plan, i);
          else stores(bounced, cover, r, site, seed + i + id * 47, plan.variant);
          if (i === marked) bands(g, cover);
        }
      },
      lost ? revision + '/damage/' + lost : revision,
      shown ? 'visible' : 'unseen',
    );
    if (!shown) continue;
    if (r.form === 'court' && site === 'derelict') transit(g, r, state.powered ? t : 0);
    movingFittings(g, r, plan, state, steady);
    drawContract(g, plan, r, state, steady);
    if (r.landmark) movingWorks(wallKit(g, x, z), r, plan, t);
    if (bay) {
      const { k, half } = bay;
      if (view.aperture) lights.push(aperture(plan, r, k, half));
      running(k, plan, half, id, t, state.powered, weather(plan)[0]);
      drift(k, plan, half, id, t);
      seep(k, plan, r, half, t);
      for (const s of pair) view.glow(...k.p(s * half * 0.78, 1.24, 0.59), 2.4, weather(plan)[0], 0.095);
    }
    work(g, r, state, t, revision, site);
    liftLights(g, r);
    freightCar(g, r, plan, state.lift ?? 0);
    signals(g, plan, r, state, steady);
    failure(g, plan, r, state, steady);
    drawReturn(g, plan, r, state, steady);
    life(g, r, site, t, steady, state.powered && outage(plan, state, r.x, r.z) < 0.5);
  }
  for (const [id, hall] of plan.halls.entries()) {
    if (!visible.halls.has(id)) continue;
    const level = elevation(plan, rooms[hall.a]!.z);
    const flat = level === elevation(plan, rooms[hall.b]!.z);
    if (hall.exterior) {
      g.cache('shift/passage/' + id, () => outsideWalk(view, plan, hall, id), revision, 'visible');
      spanLife(view, plan, hall, id, t);
      if (view.aperture)
        lights.push(projectLight(plan, -id - 1, perimeter(view, hall, plan), (hall.alongX ? hall.w : hall.d) / 2));
      continue;
    }
    if (flat && view.aperture) {
      const { side, half } = passageFace(hall, plan, id);
      if (side) lights.push(projectLight(plan, -id - 1, jamb(view, hall, side, deck + level), half));
    }
    g.cache(
      'shift/passage/' + id,
      () => {
        if (!flat) incline(g, hall, plan, id);
        else passage(g, hall, plan, id);
      },
      revision,
      'visible',
    );
    const { x, z } = hall;
    const near = Math.min(1, (30 - Math.hypot(x - cam.x, z - cam.z)) / 13);
    if (near > 0 && !plan.doors.some((d) => d.x === x && d.z === z)) {
      g.glow(x, deck + 6.21, z, 2.89, weather(plan)[0], 0.24 * near * near * (3 - 2 * near));
    }
  }
  // Existing field debris uses world heights and the event clock, just as on exterior missions.
  wear?.draw(view, revision, state.t, steady, (x, z, r) =>
    Math.hypot(cam.x - x, cam.z - z) <= 52 + r ? 'visible' : undefined,
  );
  admit(view, cam, lights, site === 'derelict' ? sunPass(steady ? 0 : state.t) : 1);
  doors(g, plan, state, revision, steady, closure);
  motes(g, cam, plan, t);
  if (state.trace) ravagerTrace(g, state.trace, steady);
  if (state.contract)
    bootTrail(g, cam, plan, t, state.contract.flood > 0 || state.contract.kind === 3 || !!state.returnLine);
  if (!state.warning || !burst(onDeck(view, plan), plan, state, steady, wear)) lamps.apply();
}
