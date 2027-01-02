//! Spot from the recruit's actual eyes. Respect both the commander's aim and the footprint
//! of the specific payload, including where the rail will acquire and where each salvo falls.

use super::{CONFIRM, Call, Calls, Run, Spotter, apart, ready};
use crate::conquest::{Conquest, Side};
use crate::maths::{clamp, min};
use crate::operation::Operation;
use crate::ordnance::sight::{dot, unit_of};
use crate::ordnance::{ARTILLERY, BARRAGE, BEAM, RAILCANNON, STRAFE, WALKING, blast, guns, reach};
use crate::rank::Rank;
use crate::tables::Kind;
use crate::vehicle::turret::way;

#[derive(Clone, Copy, Debug)]
struct Contact {
    id: u32,
    point: [f64; 3],
    hull: bool,
    heavy: bool,
    nest: bool,
}

impl Contact {
    fn at(&self) -> [f64; 2] {
        [self.point[0], self.point[2]]
    }

    fn visible(&self, run: &Run, eye: [f64; 3]) -> bool {
        let line = core::array::from_fn(|i| self.point[i] - eye[i]);
        !run.smoke_between(eye, self.point)
            && run.barrier_hit(eye, line, 1.).is_none()
            && run.damage.nearest(eye, line, 1.).is_none()
            && Conquest::sight_past(run, eye, self.point, self.hull.then_some(self.id))
    }

    fn aim(&self, run: &Run) -> Option<f64> {
        let me = &run.player;
        let eye = [me.x, me.y, me.z];
        let ray = unit_of(core::array::from_fn(|i| self.point[i] - eye[i]));
        let align = dot(ray, way(me.yaw, me.pitch));
        (align > 0.991 && self.visible(run, eye)).then_some(align)
    }

    fn value(&self, piece: u32, count: usize, ordered: bool) -> Option<f64> {
        let strong = self.heavy || self.hull || self.nest;
        // Guarded bodies only the rifle can harm are excluded before scoring.
        if !ordered && !strong && count < 4 {
            return None;
        }
        let value = match piece {
            RAILCANNON if !self.nest && (ordered || self.hull || self.heavy) => {
                if strong {
                    10.
                } else {
                    1.
                }
            }
            ARTILLERY => {
                if strong {
                    5.
                } else {
                    3.
                }
            }
            STRAFE if !self.nest && !self.hull => 2.,
            BEAM if !self.nest || ordered => 4.,
            // Do not commit a long salvo on a lone moving target.
            BARRAGE | WALKING if count >= 5 || self.nest || ordered => 1.5,
            _ => return None,
        };
        Some(value + min(8., count as f64))
    }
}

impl Run {
    pub(super) fn open_drop(&self, [x, z]: [f64; 2], pad: f64) -> bool {
        self.land.as_ref().is_some_and(|land| {
            land.past(x, z).is_none()
                && land.free(x, z, pad)
                && land.ceiling(x, z, pad, land.height(x, z)) == f64::INFINITY
        })
    }

    fn contacts(&self) -> impl Iterator<Item = Contact> {
        let hulls = self.enemy_hulls().map(|car| Contact {
            id: car.id,
            point: [car.x, car.y + 1.4, car.z],
            hull: true,
            heavy: true,
            nest: false,
        });
        let foes = self.host.iter().filter(|foe| {
            foe.kind != Kind::Bulwark
                && foe.hp > 0.
                && !foe.phased()
                && foe.ordeal.gone.is_none()
                && foe.appearance > 0.4
                && foe.t >= 0.
                && !foe.spoor.is_some_and(|trail| trail.sleeping())
        });
        hulls.chain(foes.map(|foe| Contact {
            id: foe.id,
            point: [foe.x, self.soles(foe) + foe.ordeal.up() + foe.size() * 0.6, foe.z],
            hull: false,
            heavy: foe.rank >= Rank::Elite && foe.hp > foe.full * 0.4,
            nest: foe.kind == Kind::Nest,
        }))
    }

    pub(super) fn aimed_contact(&self) -> bool {
        self.contacts().any(|foe| apart(foe.at(), [self.player.x, self.player.z]) <= 60. && foe.aim(self).is_some())
    }

    pub(super) fn spot_strike(&self, caller: Spotter, calls: &Calls, ordered: bool, squad_order: bool) -> Option<Call> {
        let mut seen = [None; 12];
        let mut count = 0;
        let aimed = ordered && squad_order;
        // Automatic looks remain bounded even in a horde. A direct order checks the actual crosshair.
        let near = self.contacts().filter(|foe| (10. ..=44.).contains(&apart(caller.at, foe.at())));
        for foe in near.take(if aimed { usize::MAX } else { 24 }) {
            if aimed && foe.aim(self).is_none() || !foe.visible(self, caller.eye) {
                continue;
            }
            seen[count] = Some(foe);
            count += 1;
            if count == seen.len() {
                break;
            }
        }
        let mut best = None;
        let mut high = 0.;
        for foe in seen.iter().flatten() {
            let at = foe.at();
            let nearby = seen.iter().flatten().filter(|other| apart(at, other.at()) < 7.).count();
            let marked = caller.focus.is_some_and(|(id, until)| id == foe.id && until > self.t);
            let priority = if aimed {
                2000. * foe.aim(self)?
            } else if marked {
                8.
            } else {
                0.
            };
            let yaw = libm::atan2(at[0] - caller.at[0], caller.at[1] - at[1]);
            // A live nest has a 1.9 m square collision panel. Set the beacon just outside its
            // near face, as a commander's throw does, keeping it inside the charge's core.
            let at = if foe.nest { [at[0] - 1.6 * libm::sin(yaw), at[1] + 1.6 * libm::cos(yaw)] } else { at };
            for piece in calls.brought {
                if !ready(calls, piece, self.t) {
                    continue;
                }
                let Some(worth) = foe.value(piece, nearby, ordered) else { continue };
                let score = worth + priority;
                if score <= high {
                    continue;
                }
                let call = Call {
                    seat: self.seat,
                    slot: caller.slot,
                    piece,
                    at,
                    target: Some(foe.id),
                    yaw,
                    seed: self.seed_piece() ^ caller.slot.wrapping_mul(0x9e37_79b9),
                    due: self.t + CONFIRM,
                    ordered,
                };
                if self.safe_strike(caller, call) {
                    best = Some(call);
                    high = score;
                }
            }
        }
        best
    }

    pub(super) fn confirm_strike(&self, caller: Spotter, call: Call) -> bool {
        self.contacts()
            .any(|foe| Some(foe.id) == call.target && apart(call.at, foe.at()) < 5. && foe.visible(self, caller.eye))
            && self.safe_strike(caller, call)
    }

    fn safe_strike(&self, caller: Spotter, call: Call) -> bool {
        let [x, z] = call.at;
        let piece = call.piece;
        let [near, far] = reach(piece);
        let occupied = self.works.strikes.iter().any(|work| apart(call.at, [work.at[0], work.at[2]]) < 18.);
        let mut incoming = self.squad.iter().flat_map(|team| team.commanders()).filter_map(|own| own.support.flight);
        if !(near..=far).contains(&apart(caller.at, call.at))
            || occupied
            || matches!(self.operation.as_deref(), Some(Operation::Conquest(fight)) if !fight.accepts_strike(call.at))
            || !self.open_drop(call.at, 0.1)
            || incoming.any(|cast| apart(call.at, [cast.x, cast.z]) < 18.)
            || matches!(piece, BEAM | RAILCANNON | BARRAGE | WALKING) && self.beneath_vessel(x, z).1
        {
            return false;
        }
        let rank = self.support.calls.rank(piece);
        match piece {
            ARTILLERY => self.clear_zone(call.at, blast::ARTILLERY.push),
            RAILCANNON => {
                let rail = self.biggest(x, z, guns::falls_within(piece, rank));
                rail.is_some_and(|(id, spot)| Some(id) == call.target && self.clear_zone(spot, blast::SLUG.push))
            }
            BEAM => self.clear_zone(call.at, 12.),
            STRAFE => {
                let (dx, dz) = (libm::sin(call.yaw), -libm::cos(call.yaw));
                // Two metres before the beacon through the full lane, with room for the fragments.
                [-2., 4., 10., 16., 22., 28., 34.]
                    .iter()
                    .all(|along| self.clear_zone([x + dx * along, z + dz * along], 8.))
            }
            BARRAGE | WALKING => {
                // Exactly the pattern launch() will use, including its rank and bearing.
                let rounds = guns::Salvo::planned(piece, rank, [x, 0., z], call.yaw, call.seed, false);
                rounds.imminent(f64::INFINITY).all(|[x, z]| {
                    let ([a, _, b], _) = self.beneath_vessel(x, z);
                    self.clear_zone([a, b], blast::ORBITAL_SHELL.push)
                })
            }
            _ => false,
        }
    }

    fn clear_zone(&self, at: [f64; 2], reach: f64) -> bool {
        self.friendly_clear(at, reach + 3., 2.)
    }

    /// A launcher can still hold its next round. Nothing here affects a round already in flight.
    pub(crate) fn safe_release(&self, [x, _, z]: [f64; 3], reach: f64, flight: f64) -> bool {
        if self.firing_spotter().is_none() {
            return true;
        }
        self.friendly_clear([x, z], reach + 1., flight)
            && !matches!(self.operation.as_deref(), Some(Operation::Conquest(fight)) if !fight.accepts_strike([x, z]))
    }

    pub(crate) fn clear_strafe_path(&self, from: [f64; 3], way: [f64; 3], reach: f64) -> bool {
        let mates = self.squad.iter().flat_map(|team| team.mates.iter().map(|mate| &mate.body));
        core::iter::once(&self.player).chain(mates).all(|who| {
            let foot = [who.x, self.feet_of(who), who.z];
            crate::ordnance::sight::meets(from, way, foot, 0.45, 1.9, reach).is_none()
        })
    }

    fn friendly_clear(&self, [x, z]: [f64; 2], buffer: f64, horizon: f64) -> bool {
        let at = [x, z];
        // Closest approach over the whole interval, even for a dash between ticks.
        let closest = |east: f64, south: f64, vx: f64, vz: f64| {
            let v2 = vx * vx + vz * vz;
            let t = if v2 > 0. { clamp(((x - east) * vx + (z - south) * vz) / v2, 0., horizon) } else { 0. };
            [x - vx * t, z - vz * t]
        };
        let safe =
            |body: &crate::parts::Player| apart(closest(body.x, body.z, body.vx, body.vz), [body.x, body.z]) > buffer;
        let threatened = |car: &crate::vehicle::Vehicle| {
            if car.hostile || !car.alive() {
                return false;
            }
            let (sin, cos) = (libm::sin(car.yaw), libm::cos(car.yaw));
            let (along, over) = (car.motion.speed, car.motion.slip);
            let [a, b] = closest(car.x, car.z, sin * along + cos * over, -cos * along + sin * over);
            car.gap(x, z) <= buffer || car.gap(a, b) <= buffer
        };
        safe(&self.player)
            && self.squad.iter().flat_map(|team| &team.mates).all(|mate| safe(&mate.body))
            && self.allies.iter().all(|ally| apart(at, [ally.x, ally.z]) > buffer)
            && !self.vehicles.iter().any(threatened)
            && !matches!(self.operation.as_deref(), Some(Operation::Conquest(fight))
                if !fight.army_clear(self, Side::Ours, at, buffer))
    }
}
