//! Field observers. Each army has one radio net. A soldier must see a worthwhile mark and hold it long enough
//! to call. After confirmation, even killing the observer cannot recall the shot. A driver can still move out.
use super::{Conquest, Side, apart};
use crate::maths::unit;
use crate::operation::Operation;
use crate::ordnance::{self, ARTILLERY, BARRAGE, RAILCANNON, blast::Charge};
use crate::parts::{Enemy, Status};
use crate::rank::Class;
use crate::run::Run;
use crate::squad::Cause;
use alloc::vec::Vec;

#[derive(Clone, Copy, Debug, PartialEq)]
struct Request {
    observer: u32,
    hull: Option<u32>,
    at: [f64; 3],
    piece: u32,
    confirm: f64,
}

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Battery {
    /// Next scan, and when each side's jet, railcannon and battery can answer another call.
    scan: [f64; 2],
    ready: [[f64; 3]; 2],
    pending: [Option<Request>; 2],
    /// The visible blast areas that the soldiers must get out of, from the live strike clocks.
    warnings: Vec<(Side, [f64; 2], f64)>,
}

impl Default for Battery {
    fn default() -> Self {
        Self { scan: [12., 16.], ready: [[0.; 3]; 2], pending: [None; 2], warnings: Vec::new() }
    }
}

impl Conquest {
    pub(crate) fn incoming(&self, side: Side, at: [f64; 2]) -> Option<([f64; 2], f64)> {
        self.blast_warning(side, |point| apart(point, at))
    }

    /// Test the hull perimeter even when its driver sits outside the blast circle. Route planning
    /// stays conservative about height until the shell's actual interception is known.
    pub(super) fn incoming_hull(&self, side: Side, car: &crate::vehicle::Vehicle) -> Option<([f64; 2], f64)> {
        self.blast_warning(side, |[x, z]| car.gap(x, z))
    }

    fn blast_warning(&self, side: Side, gap: impl Fn([f64; 2]) -> f64) -> Option<([f64; 2], f64)> {
        self.battery
            .warnings
            .iter()
            .filter(|&&(source, point, radius)| side != source && gap(point) < radius + 1.)
            .min_by(|a, b| (gap(a.1) - a.2).total_cmp(&(gap(b.1) - b.2)))
            .map(|&(_, point, radius)| (point, radius))
    }
}

/// Extra time before the radio is available after each call. Both armies have their own ship.
const REST: [f64; 5] = [64., 48., 17., 13., 10.];
const MARK: f64 = 0.68;
const SCAN: f64 = 0.72;

fn observer(foe: &Enemy) -> Option<Class> {
    let gun = foe.rifle?;
    (foe.t > 1.
        && foe.status != Status::Attack
        && !gun.blade
        && !gun.reloading
        && gun.suppressed <= 0.
        && foe.hurt <= 0.
        && foe.climb.is_none()
        && foe.march?.patient.is_none())
    .then_some(gun.class)
}

impl Conquest {
    fn sees(&self, run: &Run, foe: &Enemy, at: [f64; 3], target: Option<u32>) -> bool {
        let eye = [foe.x, run.soles(foe) + crate::faction::MUZZLE, foe.z];
        !self.obscured(eye, at) && Self::sight_past(run, eye, at, target)
    }

    pub(super) fn direct_fire(&mut self, run: &mut Run) {
        if self.won.is_none() && self.outcome.is_none() {
            for side in Side::BOTH {
                let n = side as usize;
                if self.theater.event == 5 || (self.theater.event == 8 && side == Side::Theirs) {
                    self.battery.pending[n] = None;
                    continue;
                }
                // Even a brief interruption during the hold breaks the lock. A pinned observer
                // cannot finish a call merely because the suppression wore off by the last tick.
                if let Some(call) = self.battery.pending[n]
                    && !self.soldiers(run, side).any(|foe| {
                        foe.id == call.observer && observer(foe).is_some() && self.sees(run, foe, call.at, call.hull)
                    })
                {
                    self.battery.pending[n] = None;
                    self.battery.scan[n] = self.t + SCAN;
                }
                if self.t < self.battery.scan[n] || self.armies[n].strength <= 0. {
                    continue;
                }
                self.battery.scan[n] = self.t + SCAN;
                if let Some(call) = self.battery.pending[n].take() {
                    self.confirm(run, side, call);
                } else if let Some(call) = self.spot(run, side) {
                    self.battery.scan[n] = call.confirm;
                    self.battery.pending[n] = Some(call);
                }
            }
        }
        let warnings = &mut self.battery.warnings;
        warnings.clear();
        // Fleetfall applies a blast from each side at the same point.
        if let Some(i) = self.theater.fleetfall() {
            warnings.extend(Side::BOTH.map(|side| (side, self.posts[i].at, super::theater::FLEETFALL_RADIUS)));
        }
        for shot in &run.works.strikes {
            let side = match shot.by {
                ordnance::Caller::Commander(_) | ordnance::Caller::Squadmate { .. } => Side::Ours,
                ordnance::Caller::Observer(side, _) => side,
            };
            let [x, _, z] = shot.at;
            match &shot.work {
                ordnance::Work::Artillery(jet) if shot.age < ordnance::sky::HIT && !jet.kept => {
                    warnings.push((side, [x, z], ordnance::blast::ARTILLERY.edge));
                }
                ordnance::Work::Guns(salvo) => {
                    let reach =
                        if shot.piece == RAILCANNON { ordnance::blast::SLUG } else { ordnance::blast::ORBITAL_SHELL };
                    warnings.extend(salvo.imminent(shot.age).map(|point| (side, point, reach.edge)));
                }
                _ => {}
            }
        }
    }

    /// Check again on confirmation. A friendly entering the beaten area aborts the call.
    fn safe(&self, run: &Run, side: Side, piece: u32, point: [f64; 2]) -> bool {
        if self.shielded(side.other(), point) {
            return false;
        }
        let keep = match piece {
            RAILCANNON => ordnance::blast::SLUG.edge,
            BARRAGE => ordnance::blast::ORBITAL_SHELL.edge + ordnance::guns::BATTERY_REACH,
            _ => ordnance::blast::ARTILLERY.edge,
        };
        self.army_clear(run, side, point, keep)
            && (side != Side::Ours || run.vacant(keep + 1., |x, z| apart(point, [x, z])))
            && !run
                .vehicles
                .iter()
                .any(|car| car.hostile == (side == Side::Theirs) && car.alive() && car.gap(point[0], point[1]) < keep)
    }

    /// Squad observers see the same radio outage and enemy point defence as the army.
    pub(crate) fn accepts_strike(&self, at: [f64; 2]) -> bool {
        self.theater.event != 5 && !self.shielded(Side::Theirs, at)
    }

    pub(crate) fn army_clear(&self, run: &Run, side: Side, point: [f64; 2], keep: f64) -> bool {
        self.soldiers(run, side).all(|foe| apart(point, [foe.x, foe.z]) > keep + 1.)
            && self
                .theater
                .groups
                .iter()
                .all(|reserve| reserve.side != side || reserve.count() == 0 || apart(reserve.at, point) > keep + 5.)
    }

    fn targets(&self, run: &Run, side: Side) -> Vec<[f64; 3]> {
        let mut targets: Vec<_> = self
            .soldiers(run, side.other())
            .filter(|foe| foe.t > 2.)
            .map(|foe| [foe.x, run.soles(foe) + 1.1, foe.z])
            .collect();
        if side == Side::Theirs {
            targets.extend(run.afoot().into_iter().map(|(_, at)| at));
        }
        targets
    }

    /// Count only contacts the same observer can actually see. A second soldier behind a
    /// building or wreck is no reason to bombard a lone visible target.
    fn spot(&self, run: &Run, side: Side) -> Option<Request> {
        let [bomb, rail, salvo] = self.battery.ready[side as usize];
        let battery = (self.level >= 2 || self.controls(side, 1)) && salvo <= self.t;
        let targets = if bomb <= self.t || battery { self.targets(run, side) } else { Vec::new() };
        let mut seen = Vec::new();
        let mut best = None;
        let mut most = 0.;
        for soldier in self.soldiers(run, side) {
            let Some(class) = observer(soldier) else { continue };
            let reach = match class {
                Class::Scout => 84.,
                Class::Light => 50.,
                Class::Heavy => 58.,
            };
            let distance = |[x, _, z]: [f64; 3]| apart([soldier.x, soldier.z], [x, z]);
            let mut consider = |piece, hull, at: [f64; 3], score: f64| {
                let far = distance(at);
                let specialist =
                    matches!((piece, class), (RAILCANNON, Class::Heavy) | (ARTILLERY | BARRAGE, Class::Scout));
                let worth = score + if specialist { 0.65 } else { 0. } - far / 125.;
                if far >= 15. && worth > most && self.safe(run, side, piece, [at[0], at[2]]) {
                    best = Some(Request { observer: soldier.id, hull, at, piece, confirm: self.t + MARK });
                    most = worth;
                }
            };
            if rail <= self.t {
                for car in &run.vehicles {
                    let at = [car.x, car.y + 1.4, car.z];
                    if car.hostile == (side == Side::Ours)
                        && car.alive()
                        && car.hp > 0.
                        && distance(at) <= reach
                        && self.sees(run, soldier, at, Some(car.id))
                    {
                        consider(RAILCANNON, Some(car.id), at, 6.);
                    }
                }
            }
            seen.clear();
            for &at in &targets {
                if distance(at) <= reach && self.sees(run, soldier, at, None) {
                    seen.push(at);
                }
            }
            for &at in &seen {
                let [x, _, z] = at;
                let close = seen.iter().filter(|&&[a, _, b]| apart([a, b], [x, z]) < 8.).count();
                let contested = self.posts.iter().any(|post| {
                    post.holder == Some(side) && post.slips() && apart(post.at, [x, z]) < super::post::CIRCLE
                });
                let score = close as f64 + if contested { 2. } else { 0. };
                if battery && close >= 2 && (close >= 3 || contested || bomb > self.t) {
                    consider(BARRAGE, None, at, score + 0.8);
                }
                if bomb <= self.t && (close >= 2 || (contested && (side == Side::Ours || self.level >= 2))) {
                    consider(ARTILLERY, None, at, score);
                }
            }
        }
        best
    }

    fn confirm(&mut self, run: &mut Run, side: Side, call: Request) {
        let Request { observer: id, at, piece, .. } = call;
        let [x, _, z] = at;
        let Some(spotter) = self.soldiers(run, side).find(|foe| foe.id == id && observer(foe).is_some()) else {
            return;
        };
        // Confirm a live contact on the original mark. Never chase it to a new strike point.
        let contact = if let Some(id) = call.hull {
            run.vehicles.iter().any(|car| {
                car.id == id
                    && car.hostile == (side == Side::Ours)
                    && car.alive()
                    && car.hp > 0.
                    && car.gap(x, z) < 3.
                    && self.sees(run, spotter, [car.x, car.y + 1.4, car.z], Some(car.id))
            })
        } else {
            self.targets(run, side)
                .into_iter()
                .any(|point| apart([point[0], point[2]], [x, z]) < 8. && self.sees(run, spotter, point, None))
        };
        if !contact || !self.safe(run, side, piece, [x, z]) {
            return;
        }
        let yaw = libm::atan2(x - spotter.x, spotter.z - z);
        let n = side as usize;
        let radio = if side == Side::Ours { [42., 42., 17., 13., 11.][self.level] } else { REST[self.level] };
        self.battery.scan[n] = self.t + radio * if self.controls(side, 3) { 0.72 } else { 1. };
        // The radio is shared. Each weapon also needs its own rearm interval.
        let (which, delay) = match piece {
            RAILCANNON => (1, if self.level < 2 { 105. } else { 40. }),
            BARRAGE => (2, 46.),
            _ => (0, if self.level < 2 { 75. } else { 34. }),
        };
        self.battery.ready[n][which] = self.t + delay * self.rearm(side, which);
        self.random.draw();
        let foot = [x, run.floor_under(x, z, 24.), z];
        run.launch(piece, foot, yaw, self.random.state, 0., ordnance::Caller::Observer(side, id));
        // Use the same positional lock as a thrown beacon. The strike track handles the later flyby.
        run.sound_at("beaconLock", x, z);
    }

    /// The Lattice belongs to neither army, so `soldiers` never lists it in a battle. Whatever strikes the soldiers
    /// of a place takes `harm` of each creature there as well, once, and only a commander's own weapon is paid for it.
    pub(super) fn strike_lattice(&self, run: &mut Run, commander: bool, harm: &dyn Fn(&Run, &Enemy) -> f64) {
        if !self.theater.enabled {
            return;
        }
        for index in 0..run.host.len() {
            let foe = &run.host[index];
            if foe.march.is_some() || foe.hp <= 0. || foe.t < 0. || foe.phased() {
                continue;
            }
            let hurt = harm(run, foe);
            if foe.independent() && hurt > 0. {
                let at = [foe.x, run.soles(foe) + 0.9, foe.z];
                if commander {
                    run.soldier_damage(index, hurt, 2, &["chest", "back"], at, true);
                } else {
                    run.struck_by_army(foe.id, hurt, &["chest", "back"], at);
                }
            } else if commander {
                run.pound(index, hurt);
            } else {
                run.faction_hit(index, hurt);
            }
        }
    }

    /// A Fleetfall hits both armies, but the swarm only once.
    pub(super) fn blast_lattice(&self, run: &mut Run, burst: [f64; 3], charge: &Charge) {
        self.strike_lattice(run, false, &|run, foe| {
            charge.harm(charge.gap(burst, [foe.x, run.soles(foe) + 1., foe.z]))
        });
    }

    pub(super) fn impact(&mut self, run: &mut Run, side: Side, [x, y, z]: [f64; 3], charge: &Charge) {
        let range = |at: [f64; 3]| charge.gap([x, y, z], at);
        self.shell_sections(run, side, [x, y, z], charge.edge, &|at| charge.harm(range(at)));
        let struck: Vec<_> = self
            .soldiers(run, side.other())
            .filter_map(|foe| {
                let at = [foe.x, run.soles(foe) + 1., foe.z];
                let harm = charge.harm(range(at));
                (harm > 0.).then_some((foe.id, harm, at))
            })
            .collect();
        for (id, harm, at) in struck {
            self.cut_down(run, side, id, harm, at);
        }
        let hulls: Vec<_> = run
            .vehicles
            .iter()
            .filter(|car| car.alive() && car.hostile == (side == Side::Ours))
            .map(|car| (car.id, car.blast_gap([x, y, z])))
            .filter(|&(_, gap)| gap < charge.edge)
            .collect();
        for (id, gap) in hulls {
            run.batter_hull(id, charge.hull * (1. - 0.7 * unit(gap / charge.edge)), [x, z], false);
        }
        if side == Side::Theirs {
            for (slot, at) in run.afoot() {
                let hurt = charge.hurt(range(at));
                if hurt > 0. {
                    run.stand_in(slot);
                    run.harm(Cause::Blast, x, z, hurt);
                    run.stand_back();
                }
            }
        }
    }
}

impl Run {
    pub(crate) fn army_charge(&mut self, side: Side, at: [f64; 3], charge: &Charge) {
        self.with_operation(|op, run| {
            if let Operation::Conquest(fight) = op {
                fight.impact(run, side, at, charge);
                fight.blast_lattice(run, at, charge);
            }
        });
    }
}

#[cfg(test)]
mod tests;
