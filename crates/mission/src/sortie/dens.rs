//! A building may have Lattice occupants without becoming a task. Reuse the furnished approach as a
//! waypoint, not a spawn on top of the cabinet. Nests have their own band, and the ways go round each while it stands.
use super::{Band, Lead, Roam, Sortie, apart};
use crate::destruction::field::Kind as Solid;
use crate::foes::navigation::RADIUS;
use crate::land::{Land, STEP};
use crate::maths::{Random, max};
use crate::parts::{Enemy, Status};
use crate::rank::Rank;
use crate::run::Run;
use crate::spoils::Finds;
use crate::tables::Kind;
use alloc::{sync::Arc, vec::Vec};

type At = [f64; 3];
const WAKE: f64 = 105.;
const SLEEP: f64 = 150.;
const SPACING: f64 = 48.;
const CHECK: f64 = 0.4;

#[derive(Debug, Clone, Copy, PartialEq)]
struct Room {
    at: At,
    solid: usize,
    yaw: f64,
    floor: u16,
}

#[derive(Debug, Clone, Copy, PartialEq)]
struct Guard {
    kind: Kind,
    hp: Option<f64>,
}

#[derive(Debug, Clone, PartialEq)]
struct Den {
    room: Room,
    at: At,
    lower: At,
    body: usize,
    health: f64,
    awake: bool,
    waiting: Vec<Guard>,
    hatch: f64,
}

#[derive(Debug, Clone, Copy, PartialEq)]
struct Trace {
    id: usize,
    due: Option<f64>,
    hatched: bool,
    cleared: bool,
}

#[derive(Debug, Default, Clone, PartialEq)]
pub(super) struct Quarters {
    rooms: Arc<[Room]>,
    dens: Vec<Den>,
    trace: Option<Trace>,
    check: f64,
    broken: usize,
}

fn flat([x, _, z]: At) -> [f64; 2] {
    [x, z]
}

fn fits(land: &Land, [x, y, z]: At, pad: f64) -> bool {
    land.clear_at(x, z, y, pad) && (land.floor_at(x, z, y, pad) - y).abs() < 0.17
}

/// A soldier on another floor does not block the hatch. Check AI squadmates and downed bodies too.
fn occupied(run: &Run, [x, y, z]: At) -> bool {
    let near =
        |body: &crate::parts::Player| (body.motion.height - y).abs() < 1.7 && apart([body.x, body.z], [x, z]) < 2.4;
    near(&run.player) || (0..crate::squad::SEATS as u32).filter_map(|slot| run.body(slot)).any(near)
}

impl Quarters {
    pub(super) fn plan(
        land: &mut Land,
        finds: &Finds,
        seed: u32,
        landing: [f64; 2],
        exit: [f64; 2],
        level: usize,
    ) -> Self {
        let mut rooms: Vec<_> = finds.rooms().map(|(at, yaw, solid, floor)| Room { at, solid, yaw, floor }).collect();
        // Use a separate stream. A new apartment must not roll different mission rewards.
        let mut rng = Random { state: seed ^ 0xdfa7_78d1 };
        for i in (1..rooms.len()).rev() {
            let pick = (rng.draw() * (i + 1) as f64) as usize;
            rooms.swap(i, pick.min(i));
        }
        let mut dens: Vec<Den> = Vec::new();
        let before = land.field.count();
        for &room in &rooms {
            if dens.len() >= 10 + level * 3 {
                break;
            }
            let [x, y, z] = room.at;
            if apart([x, z], landing) < 25.
                || apart([x, z], exit) < 17.
                || dens.iter().any(|den| apart([x, z], flat(den.at)) < SPACING)
                || !fits(land, room.at, 0.41)
            {
                continue;
            }
            let lower = if room.floor == 0 {
                let to = [x + libm::sin(room.yaw) * 2.1, y, z + libm::cos(room.yaw) * 2.1];
                if !fits(land, to, 0.34) {
                    continue;
                }
                to
            } else {
                let Some(to) = land.landing_at(room.at, false) else { continue };
                if !fits(land, to, 0.32) {
                    continue;
                }
                to
            };
            // Keep 1 m of clear ground between the clutch and the loot approach. Prefer the outer
            // wall. Reject tight rooms rather than plugging the doorway, a landing or the central aisle.
            let (sin, cos) = libm::sincos(room.yaw);
            let Some(at) = [2.18, 1.94, 2.75].into_iter().find_map(|offset| {
                let at = [x + cos * offset, y, z - sin * offset];
                (fits(land, at, 1.02)
                    && apart(flat(at), flat(lower)) > 2.2
                    && [-0.89, 0.89].into_iter().all(|side| {
                        [-0.89, 0.89].into_iter().all(|depth| fits(land, [at[0] + side, y, at[2] + depth], 0.06))
                    }))
                .then_some(at)
            }) else {
                continue;
            };
            let body = land.field.count();
            if !land.field.register([at[0], y + 0.75, at[2]], [1.9, 1.5, 1.9], 0., Solid::Nest) {
                continue;
            }
            dens.push(Den {
                room,
                at,
                lower,
                body,
                health: 1.,
                awake: false,
                waiting: alloc::vec![Guard { kind: Kind::Skitter, hp: None }],
                hatch: 0.,
            });
        }
        // The ways were worked out before there was a nest to go round.
        if !dens.is_empty() {
            land.lead_round(before, landing, land.step * 1.5);
        }
        Self { rooms: rooms.into(), dens, trace: None, check: 0., broken: land.field.broken() }
    }

    pub(super) fn reserve(&self, bands: &mut Vec<Band>) {
        for den in &self.dens {
            let mut band = Band::new(flat(den.at));
            // This group gets reinforcements from its brood, not a second breach under the floor.
            band.tries = u8::MAX;
            bands.push(band);
        }
    }
    pub(super) fn owns(&self, id: usize, camps: usize) -> bool {
        (camps..camps + self.dens.len()).contains(&id)
    }
}

impl Sortie {
    pub(super) fn reserved(&self) -> usize {
        self.camps.len() + self.quarters.dens.len()
    }

    // One optional room per sortie. A rescue or report reveals its real location and storey.
    // At a lost settlement the clutch can stir by proximity without waiting for a report.
    pub(super) fn trace_room(&mut self, run: &mut Run, reported: bool, outbreak: bool) {
        if self.quarters.trace.is_none() {
            if !reported && !outbreak {
                return;
            }
            let Some(id) = self
                .quarters
                .dens
                .iter()
                .position(|den| den.health > 0. && (reported || run.nearest(den.at[0], den.at[2]) < 35.))
            else {
                return;
            };
            self.quarters.trace = Some(Trace { id, due: None, hatched: false, cleared: false });
            if let Some(front) = &mut run.front {
                front.nest_call("Patrol found a clutch. Check your wrist", flat(self.quarters.dens[id].at));
            }
        }
        let Some(trace) = self.quarters.trace.as_mut() else { return };
        if trace.cleared {
            return;
        }
        let den = &mut self.quarters.dens[trace.id];
        let [x, _, z] = den.at;
        if den.health <= 0. {
            trace.cleared = true;
            self.wait = max(self.wait, 30.);
            self.patrol = max(self.patrol, 1.);
            if let Some(front) = &mut run.front {
                front.nest_call("Clutch destroyed. Patrols delayed", [x, z]);
            }
        } else if !trace.hatched && den.awake && run.nearest(x, z) <= 28. {
            let Some(due) = trace.due else {
                trace.due = Some(self.t + 5.);
                run.enemy_sound("bwHatch", x, z);
                return;
            };
            if self.t >= due {
                // The usual room occupancy, population and floor checks still decide when they can emerge.
                let id = self.camps.len() + trace.id;
                let taken = self.bands[id].count as usize + den.waiting.len();
                let room = (2 + self.level).saturating_sub(taken);
                for kind in [Kind::Husk, Kind::Skitter].into_iter().take(room) {
                    den.waiting.push(Guard { kind, hp: None });
                }
                trace.hatched = true;
            }
        }
    }

    pub(super) fn write_trace(&self, out: &mut crate::json::Writer<'_>) {
        let Some(trace) = self.quarters.trace else { return };
        let den = &self.quarters.dens[trace.id];
        out.open("trace", "{");
        out.number("x", den.at[0]);
        out.number("z", den.at[2]);
        out.whole("floor", u32::from(den.room.floor) + 1);
        out.flag("cleared", trace.cleared);
        if let Some(due) = trace.due
            && !trace.hatched
            && !trace.cleared
        {
            out.number("left", max(0., due - self.t));
        }
        out.close("}");
    }

    pub(super) fn tend_dens(&mut self, run: &mut Run, dt: f64) {
        if self.quarters.dens.is_empty() {
            return;
        }
        let Some(land) = run.land.as_deref() else { return };
        let broken = land.field.broken();
        let review = self.t >= self.quarters.check;
        let changed = broken != self.quarters.broken;
        if review {
            self.quarters.check = self.t + CHECK;
        }
        self.quarters.broken = broken;
        if review && let Some(bits) = self.survey.as_ref().and_then(|survey| survey.after) {
            let reported = run.front.as_deref().is_some_and(crate::front::Front::sent_report);
            self.trace_room(run, reported, bits & crate::aftermath::INFESTED != 0);
        }
        let hatch_time = self.rules().hatch;
        for i in 0..self.quarters.dens.len() {
            let id = self.camps.len() + i;
            let den = &mut self.quarters.dens[i];
            if !den.awake && !review && !changed {
                continue;
            }
            let [x, y, z] = den.at;
            let ours = |actor: &Enemy| actor.roam.is_some_and(|roam| roam.band == id);
            let nest = |actor: &Enemy| ours(actor) && actor.kind == Kind::Nest;
            if den.health > 0. {
                // Losing a desk changes the loot, not the nest. Only losing its actual footing kills it.
                let standing =
                    !changed || run.land.as_ref().is_some_and(|land| (land.floor_at(x, z, y, 0.1) - y).abs() < 0.17);
                let health = if !standing {
                    0.
                } else if den.awake {
                    run.host.iter().find(|actor| nest(actor) && actor.hp > 0.).map_or(0., |actor| actor.hp / actor.full)
                } else {
                    den.health
                };
                den.health = health;
                if health <= 0. {
                    if let Some(land) = &mut run.land {
                        land.raze(den.body);
                    }
                    if !standing {
                        run.host.retain(|actor| !nest(actor));
                    }
                }
            }
            let alive = den.health > 0.;
            if !den.awake {
                if !alive || run.nearest(x, z) > WAKE {
                    continue;
                }
                let k = run.hatch(Kind::Nest, Rank::Minor, x, z, 0.);
                let foe = &mut run.host[k];
                foe.lift = y;
                foe.status = Status::Idle;
                foe.hp = foe.full * den.health;
                foe.roam = Some(Roam::new(id));
                den.awake = true;
                self.bands[id].count = 0;
            }
            let guard = |actor: &Enemy| ours(actor) && actor.hp > 0. && actor.kind != Kind::Nest;

            if review
                && run.nearest(x, z) > SLEEP
                && !run.host.iter().any(|actor| guard(actor) && run.nearest(actor.x, actor.z) < WAKE)
            {
                // The band count is from the previous tick. A guard killed this tick must stay dead.
                if alive {
                    for foe in run.host.iter().filter(|foe| guard(foe)) {
                        den.waiting.push(Guard { kind: foe.kind, hp: Some(foe.hp) });
                    }
                }
                den.hatch = 0.;
                den.awake = false;
                run.host.retain(|actor| !ours(actor));
                continue;
            }
            if !alive {
                continue;
            }
            let full = 2 + self.level;
            let hunting = self.bands[id].hunts(self.t) && run.nearest(x, z) < 52.;
            if !self.bands[id].wary(self.t) {
                den.hatch = 0.;
            }
            if hunting && self.bands[id].count as usize + den.waiting.len() < full {
                let urgent = run.host.iter().any(|foe| nest(foe) && foe.hasten_hatch());
                den.hatch = if urgent { hatch_time } else { den.hatch + dt };
            }
            // A blocked egg waits until an active hunt has room for it. Returning guards take priority.
            let due = hunting && den.hatch >= hatch_time && den.waiting.is_empty();
            if !review || (!due && den.waiting.is_empty()) {
                continue;
            }
            let count = run.host.iter().filter(|foe| guard(foe)).count();
            let [side, h, depth] = den.room.at;
            if count >= full
                || occupied(run, den.room.at)
                || run.host.iter().any(|actor| {
                    actor.hp > 0. && (actor.lift - h).abs() < 1.55 && apart([side, depth], [actor.x, actor.z]) < 1.12
                })
                || !run.land.as_ref().is_some_and(|land| fits(land, den.room.at, 0.39))
            {
                continue;
            }
            if self.room(run) == 0 {
                continue;
            }
            let den = &mut self.quarters.dens[i];
            let kind = if count % 3 == 1 { Kind::Husk } else { Kind::Skitter };
            let spawn = den.waiting.pop().unwrap_or(Guard { kind, hp: None });
            let k = run.hatch(spawn.kind, Rank::Minor, side, depth, if due { 0.22 } else { 0.01 });
            let foe = &mut run.host[k];
            foe.lift = h;
            foe.hp = spawn.hp.unwrap_or(foe.full);
            foe.roam = Some(Roam::new(id));
            if due {
                run.enemy_sound("bwHatch", x, z);
                den.hatch = 0.;
            }
        }
    }

    /// Guards range between their own landing and the ground. A passing patrol can independently
    /// inspect a furnished room, including one without a nest, then return to the street.
    pub(super) fn explore(&self, run: &Run, foe: &Enemy, roam: &mut Roam) -> Option<Lead> {
        let land = run.land.as_ref()?;
        let at = [foe.x, foe.z];
        let stationed = roam.band.checked_sub(self.camps.len()).and_then(|i| self.quarters.dens.get(i));
        if let Some(den) = stationed {
            if self.t < roam.again {
                return Some(Lead::Stand);
            }
            let upright = fits(land, den.room.at, 0.34);
            let target = if !upright || roam.returning { den.lower } else { den.room.at };
            if roam.stuck > 1.3 || ((foe.lift - target[1]).abs() < 0.45 && apart(at, flat(target)) < 0.52) {
                roam.stuck = 0.;
                roam.returning = !roam.returning;
                roam.again = self.t + 1.6 + f64::from(foe.id % 4) * 0.43;
                return Some(Lead::Stand);
            }
            return Some(Lead::Inspect(target));
        }
        if self.quarters.rooms.is_empty() || self.t < roam.again || foe.flicker.is_some() {
            return None;
        }
        let street = |[x, z]: [f64; 2]| {
            let y = land.height(x, z);
            (land.reaches(x, z) && land.free(x, z, RADIUS) && !land.ceiling(x, z, RADIUS, y).is_finite())
                .then_some([x, y, z])
        };
        if roam.visit.is_none() {
            // Keep a rear guard with an objective, even on a street lined with shops.
            if roam.band < self.camps.len() && !foe.id.is_multiple_of(3) {
                return None;
            }
            roam.again = self.t + 5.2;
            let origin = street(at)?;
            if (foe.lift - origin[1]).abs() > STEP {
                return None;
            }
            let rooms = &self.quarters.rooms;
            let start = (foe.id as usize + (self.t / 5.) as usize) % rooms.len();
            let pick = (start..rooms.len()).chain(0..start).find(|&i| {
                let room = rooms[i];
                (room.at[0] - foe.x).abs() < 17.
                    && apart(at, flat(room.at)) < 17.
                    && land.standing(room.solid)
                    && fits(land, room.at, 0.33)
                    && if room.floor == 0 {
                        land.patrol_exit(room.at, at)
                    } else {
                        land.landing_at(room.at, false).is_some_and(|lower| land.patrol_exit(lower, at))
                    }
            })?;
            roam.visit = Some((pick, at));
            roam.returning = false;
            roam.stuck = 0.;
            roam.again = self.t;
        }
        let (pick, start) = roam.visit?;
        let room = self.quarters.rooms[pick];
        if roam.stuck > 1.5 {
            roam.finish_visit(self.t + 9.);
            return None;
        }
        if !roam.returning && !land.standing(room.solid) {
            roam.returning = true;
            roam.rests = self.t;
        }
        if self.t < roam.rests {
            return Some(Lead::Stand);
        }
        // Give the guide the actual street destination. It descends by this house's stairs, then
        // solves the walk out through the doorway without stopping on the bottom landing.
        let goal = if roam.returning {
            let Some(origin) = street(start) else {
                roam.finish_visit(self.t + 9.);
                return None;
            };
            origin
        } else {
            room.at
        };
        if (foe.lift - goal[1]).abs() < 0.4 && apart(at, flat(goal)) < 0.48 {
            if roam.returning {
                roam.finish_visit(self.t + 17.);
            } else {
                roam.returning = true;
                roam.rests = self.t + 2.4;
            }
            return Some(Lead::Stand);
        }
        Some(Lead::Inspect(goal))
    }
}

#[cfg(test)]
#[path = "dens_tests.rs"]
mod tests;
