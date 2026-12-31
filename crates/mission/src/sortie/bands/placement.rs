//! Admission to open ground. Roamers must be concealed from the entire squad. A
//! mission raid on bare ground instead warns the squad and climbs out in view.

use super::{Band, Kind, Land, RADIUS, RAID, Run, Sortie, apart};
use crate::front::Front;
use crate::squad::SEATS;
use alloc::vec::Vec;

type Point = [f64; 2];
pub(super) const SAFE: f64 = 45.;
const GAP: f64 = 1.2;

pub(super) fn outside(land: &Land, [x, z]: Point) -> bool {
    !land.ceiling(x, z, RADIUS, land.height(x, z)).is_finite()
}

/// The same field, current destruction, hulls and soldiers the band will meet on its first step.
fn available(run: &Run, land: &Land, front: Option<&Front>, at: Point, clearance: f64) -> bool {
    let [x, z] = at;
    land.free(x, z, 0.6) && land.reaches(x, z) && outside(land, at) && unoccupied(run, front, at, clearance, 3.)
}

/// Delayed actors already own their footprint. Reserve it until they die or leave.
pub(in crate::sortie) fn unoccupied(
    run: &Run,
    front: Option<&Front>,
    [x, z]: Point,
    clearance: f64,
    hull: f64,
) -> bool {
    let square = |px: f64, pz: f64| (x - px) * (x - px) + (z - pz) * (z - pz);
    run.vacant(clearance * clearance, square)
        && run.vehicles.iter().all(|car| car.gap(x, z) >= hull)
        && !front.is_some_and(|line| line.occupied(x, z, GAP))
        && !run.host.iter().any(|foe| foe.hp > 0. && square(foe.x, foe.z) < GAP * GAP)
}

/// Check the whole height and both shoulders. A bollard can hide just the centre.
/// The room has no knowledge of a local field of view, so test in all directions.
pub(super) fn hidden_from_team(run: &Run, at: Point, kind: Kind) -> bool {
    let Some(land) = run.land.as_deref() else { return false };
    let [x, z] = at;
    let base = land.height(x, z);
    let floor = base - run.ground_dig(x, z, base);
    let high = floor + kind.size();
    let middle = floor + kind.size() * 0.5;
    let blind = |body: &crate::parts::Player| {
        let eye = [body.x, body.y, body.z];
        let distance = apart(at, [body.x, body.z]);
        if distance < GAP {
            return false;
        }
        let scale = RADIUS / distance;
        let (dx, dz) = ((z - body.z) * scale, (body.x - x) * scale);
        let targets =
            [[x, high, z], [x, middle, z], [x, floor + 0.2, z], [x + dx, middle, z + dz], [x - dx, middle, z - dz]];
        if targets.into_iter().any(|target| land.sees(&run.damage, eye, target)) {
            return false;
        }
        // A downed camera can see under a fence. Allow for the raised view of a vehicle crew too.
        if body.hp <= 0. && land.sees(&run.damage, [body.x, body.y - 1.15, body.z], [x, middle, z]) {
            return false;
        }
        !run.vehicles.iter().any(|car| {
            car.wrecked.is_none()
                && car.covers(body.x, body.z, 0.5)
                && land.sees(&run.damage, [body.x, body.y + 3.1, body.z], [x, high, z])
        })
    };
    // body() includes the soldier under local control when there is a squad.
    if run.squad.is_some() {
        (0..SEATS).filter_map(|slot| run.body(slot as u32)).all(blind)
    } else {
        blind(&run.player)
    }
}

pub(super) fn hidden(run: &Run, land: &Land, at: Point, kind: Kind) -> bool {
    available(run, land, run.front.as_deref(), at, SAFE) && hidden_from_team(run, at, kind)
}

/// Place a loose file advancing on its next waypoint. At most fifteen candidates,
/// already spaced apart, with no map-wide search or dice consumed on a failed attempt.
pub(super) fn formation(run: &Run, anchor: Point, toward: Point, count: u32, kind: Kind) -> Vec<Point> {
    let Some(land) = run.land.as_deref() else { return Vec::new() };
    let distance = apart(toward, anchor);
    if count == 0
        || !(1.0..=60.).contains(&distance)
        || !land.free(toward[0], toward[1], RADIUS)
        || !land.reaches(toward[0], toward[1])
        || !outside(land, toward)
    {
        return Vec::new();
    }
    let dx = (toward[0] - anchor[0]) / distance;
    let dz = (toward[1] - anchor[1]) / distance;
    let mut spots = Vec::with_capacity(count.min(15) as usize);
    for back in [0., 2.4, 4.8] {
        for side in [0., -2., 2., -4., 4.] {
            let at = [anchor[0] - dx * back - dz * side, anchor[1] - dz * back + dx * side];
            if hidden(run, land, at, kind) && land.straight(at, toward, RADIUS) {
                spots.push(at);
                if spots.len() == count as usize {
                    return spots;
                }
            }
        }
    }
    spots
}

pub(super) enum Arrival<'a> {
    Raid(u32),
    Post(&'a Front),
}

impl Arrival<'_> {
    pub(super) fn clearance(&self) -> f64 {
        match self {
            Self::Raid(_) => RAID[0] * 0.6,
            Self::Post(front) if front.quiet() => 82.,
            Self::Post(_) => 32.,
        }
    }
}

impl Sortie {
    pub(super) fn muster(&mut self, run: &mut Run, at: Point, count: u32, band: Band) {
        self.muster_from(run, at, count, band, 0);
    }

    /// A split wave keeps the original order of species across both groups.
    pub(super) fn muster_from(&mut self, run: &mut Run, at: Point, count: u32, band: Band, offset: u32) {
        self.arrive(run, at, count, band, Arrival::Raid(offset));
    }

    pub(super) fn arrive(&mut self, run: &mut Run, at: Point, count: u32, band: Band, arrival: Arrival<'_>) {
        let count = count.min(self.room(run));
        if count == 0 {
            return;
        }
        let clearance = arrival.clearance();
        let (offset, quiet) = match arrival {
            Arrival::Raid(offset) => (offset, false),
            Arrival::Post(front) => (0, front.quiet()),
        };
        let id = self.form(band);
        let mut exposed = 0;
        for n in offset..offset + count {
            let Some(land) = run.land.as_deref() else { return };
            let front = match arrival {
                Arrival::Raid(_) => run.front.as_deref(),
                Arrival::Post(front) => Some(front),
            };
            let kind = self.rules().recruit(n, 0.).0;
            let mut ready = None;
            // Cover at the group's centre promises nothing about a flank nine metres away.
            // Prefer the first concealed position. Never stack bodies on a rejected point.
            for _ in 0..6 {
                let Some(spot) = land.beside(&mut self.random, at, 0.5, 9.) else { break };
                if !available(run, land, front, spot, clearance) || !land.straight(at, spot, RADIUS) {
                    continue;
                }
                if hidden_from_team(run, spot, kind) {
                    ready = Some((spot, false));
                    break;
                }
                if ready.is_some() {
                    break;
                }
                ready = Some((spot, true));
            }
            let Some((spot, seen)) = ready else { continue };
            let delay = if seen {
                if exposed == 0 {
                    run.sound_at(if quiet { "bwHatch" } else { "alarm" }, spot[0], spot[1]);
                }
                exposed += 1;
                // A distant attack on a garrison can begin during the landing lull.
                let warning = if quiet { 0.35 } else { 0.85 };
                warning + 1.5 * f64::from(exposed) / f64::from(count)
            } else {
                0.
            };
            self.recruit(run, id, spot, n, delay);
            self.bands[id].count += 1;
        }
    }
}

#[cfg(test)]
#[path = "placement_tests.rs"]
mod tests;
