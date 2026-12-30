//! A single pass down the radioed line. The pilot never steers onto a moving target. Infantry can
//! vacate the line during the warning and anti-air fire can cut the pass short.
use super::*;
use crate::squad::Cause;

const WARNING: f64 = 2.7;
const PASS: f64 = 3.;
const HEIGHT: f64 = 39.;
const RADIUS: f64 = 4.;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Sortie {
    pub(super) id: u32,
    pub(super) hp: f64,
    at: Position,
    yaw: f64,
    starts: f64,
    rounds: u32,
}

impl Sortie {
    /// The garrison's failing reconnaissance flight crosses its last mark on this same approach.
    pub(crate) fn damaged(id: u32, at: Position, yaw: f64, over: f64) -> Self {
        Self { id, hp: 0.2, at, yaw, starts: over - 1.5, rounds: 0 }
    }

    fn line(&self, distance: f64) -> Point {
        [self.at[0] + distance * libm::sin(self.yaw), self.at[2] - distance * libm::cos(self.yaw)]
    }

    pub(crate) fn position(&self, now: f64) -> Position {
        let [x, z] = self.line((now - self.starts - 1.5) * 23.);
        [x, self.at[1] + HEIGHT, z]
    }

    fn target(&self, run: &Run, when: f64) -> Position {
        let [x, z] = self.line((when - self.starts - 1.5) * 10.);
        [x, run.soil(x, z) + 0.6, z]
    }
}

impl Conquest {
    pub(super) fn air_support(&mut self, run: &mut Run, side: Side) {
        let index = side as usize;
        if self.combined.flights[index].is_some() || self.t < max(16., self.combined.air_after[index]) {
            return;
        }
        self.combined.air_after[index] = self.t + 1.;
        if !self.controls(side, 0) || self.theater.event == 5 {
            return;
        }
        let Some(base) = self
            .posts
            .iter()
            .enumerate()
            .find(|(i, post)| post.holder == Some(side) && self.theater.roles.get(*i) == Some(&0))
            .map(|(_, post)| post.at)
        else {
            return;
        };
        let Some(at) = self.last_report(run, side, base, 0. ..f64::INFINITY) else { return };
        let yaw = bearing(base, at);
        run.n += 1;
        self.combined.flights[index] =
            Some(Sortie { id: run.n, hp: 1., at: floor(run, at), yaw, starts: self.t + WARNING, rounds: 0 });
        self.combined.air_after[index] = self.t + if self.theater.phase >= 2 { 41. } else { 54. };
        run.sound_at("orbAim", at[0], at[1]);
    }

    pub(super) fn strafe(&mut self, run: &mut Run, side: Side) {
        let index = side as usize;
        let Some(mut flight) = self.combined.flights[index].take() else { return };
        let above = flight.position(self.t);
        if flight.hp <= 0. {
            run.burst(above, "#ffa653", 32, 9.);
            run.sound_at("wreck", above[0], above[2]);
            return;
        }
        let elapsed = self.t - flight.starts;
        if elapsed >= PASS + 1. {
            return;
        }
        if flight.rounds <= 10 && elapsed >= f64::from(flight.rounds) * 0.3 {
            let aim = flight.target(run, flight.starts + f64::from(flight.rounds) * 0.3);
            let ray: Position = core::array::from_fn(|i| aim[i] - above[i]);
            let (near, hull) = Self::first_hit(run, None, above, ray);
            let barrier = self.barrier_hit(above, ray, near);
            let stop = barrier.map_or(near, |(_, at)| at);
            let impact = core::array::from_fn(|i| above[i] + stop * ray[i]);
            self.impact_pass(run, side, impact);
            // Resolve shelter before breaking the surface, as for the squad's gun run.
            if let Some((index, _)) = barrier {
                self.strike_barrier(run, index, 2);
            } else if hull.is_none() && stop < 1. {
                run.shoot_land(above, ray, stop, 1);
                run.pummel(impact, crate::destruction::collapse::ROUND);
            }
            flight.rounds += 1;
        }
        self.combined.flights[index] = Some(flight);
    }

    fn impact_pass(&mut self, run: &mut Run, side: Side, at: Position) {
        let [x, _, z] = at;
        run.sound_at("raiderShot", x, z);
        run.burst(at, "#ffc982", 9, 4.);
        self.pin(run, side, at, 8., 0.85);
        let sees = |run: &Run, to: Position| run.land.as_deref().is_some_and(|land| land.sees(&run.damage, at, to));
        let share = |run: &Run, to: Position| {
            let delta: Position = core::array::from_fn(|i| to[i] - at[i]);
            let far = hypot(&delta);
            if far < RADIUS && sees(run, to) { 1. - far / RADIUS } else { 0. }
        };
        let victims: Vec<_> = self
            .soldiers(run, side.other())
            .filter_map(|foe| {
                let to = [foe.x, run.soles(foe) + 1., foe.z];
                let hit = share(run, to);
                (hit > 0.).then_some((foe.id, to, hit))
            })
            .collect();
        let hulls: Vec<_> = run
            .vehicles
            .iter()
            .filter_map(|car| {
                if car.hostile != (side == Side::Ours)
                    || !car.alive()
                    || car.blast_gap(at) >= RADIUS
                    || !sees(run, [car.x, car.y + 1., car.z])
                {
                    return None;
                }
                Some((car.id, 1. - car.blast_gap(at) / RADIUS))
            })
            .collect();
        let squad: Vec<_> = run
            .afoot()
            .into_iter()
            .filter_map(|(slot, [sx, sy, sz])| {
                let hit = share(run, [sx, sy - 0.6, sz]);
                (side == Side::Theirs && hit > 0.).then_some((slot, hit))
            })
            .collect();
        self.strike_lattice(run, false, &|run, foe| 2.5 * share(run, [foe.x, run.soles(foe) + 1., foe.z]));
        for (id, to, hit) in victims {
            self.cut_down(run, side, id, 2.5 * hit, to);
        }
        for (id, hit) in hulls {
            run.batter_hull(id, 13. * hit, [x, z], false);
        }
        for (slot, hit) in squad {
            run.stand_in(slot);
            run.harm(Cause::Blast, x, z, 12. * hit);
            run.stand_back();
        }
    }

    pub(super) fn write_flights(&self, out: &mut Writer<'_>, run: &Run) {
        for side in Side::BOTH {
            let Some(flight) = self.combined.flights[side as usize] else { continue };
            let elapsed = self.t - flight.starts;
            let target = if elapsed < 0. { flight.at } else { flight.target(run, self.t) };
            let (action, eta) = if elapsed < 0. {
                (1, -elapsed)
            } else if elapsed <= PASS {
                (2, PASS - elapsed)
            } else {
                (0, 1. + PASS - elapsed)
            };
            Asset {
                kind: "gunship",
                id: flight.id,
                side,
                at: flight.position(self.t),
                target,
                yaw: flight.yaw,
                hp: flight.hp,
                action,
                eta,
            }
            .write(out);
        }
    }
}
