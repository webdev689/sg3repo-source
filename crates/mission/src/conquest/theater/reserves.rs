//! Distant sections trade fire and advance twice a second. Each section commits real soldiers
//! near the squad. Shots and blasts reach the second line even when the active line is full.
use super::{Conquest, Run, Side, apart, max};
use crate::maths::{hypot, min};
use crate::ordnance::blast::Charge;
const MAX_SECTIONS: usize = 20;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(in crate::conquest) struct Group {
    pub(in crate::conquest) side: Side,
    pub(in crate::conquest) at: [f64; 2],
    pub(super) goal: usize,
    pub(super) alive: u8,
    fires: f64,
    pub(super) from: [f64; 2],
    pub(super) moved: f64,
    pub(super) fired: f64,
    pub(super) target: [f64; 2],
}

impl Conquest {
    pub(super) fn open_reserves(&mut self, run: &Run) {
        if !self.theater.enabled || !self.theater.groups.is_empty() {
            return;
        }
        let Some(land) = run.land.as_deref() else { return };
        let sections = if self.theater.variant == 5 { 16 + self.level } else { 3 + self.level * 2 };
        for side in Side::BOTH {
            let homes: alloc::vec::Vec<_> =
                self.posts.iter().filter(|post| post.holder == Some(side)).map(|post| post.at).collect();
            if homes.is_empty() {
                continue;
            }
            for n in 0..sections {
                let home = homes[n % homes.len()];
                let mut at = home;
                for trial in 0..8 {
                    if let Some(point) = land.beside(&mut self.theater.random, home, 6., 24. + 2. * trial as f64)
                        && self.theater.groups.iter().all(|reserve| apart(point, reserve.at) > 5.)
                        && Self::off_hulls(run, point)
                        && run.vacant(5., |x, z| apart(point, [x, z]))
                    {
                        at = point;
                        break;
                    }
                }
                let goal = 1 + (n + side as usize) % 3;
                self.theater.groups.push(Group {
                    side,
                    at,
                    goal,
                    alive: 0b1111,
                    from: at,
                    moved: -1.,
                    fired: -1.,
                    target: at,
                    fires: 1. + n as f64 * 0.45,
                });
            }
        }
    }

    /// A round must not hit a soldier twice in the tick his reserve section commits.
    /// Transfer first, then resolve both armies' remaining fire simultaneously.
    pub(super) fn advance_reserves(&mut self, run: &mut Run) {
        if self.theater.groups.is_empty() {
            return;
        }
        let mut live = [&self.friends, &run.host]
            .map(|army| army.iter().filter(|soldier| soldier.hp > 0. && soldier.march.is_some()).count());
        for n in 0..self.theater.groups.len() {
            let group = self.theater.groups[n];
            let side = group.side;
            let index = side as usize;
            let extra = if self.theater.variant == 5 { 8 } else { 4 };
            let room = (self.armies[index].most as usize + extra).saturating_sub(live[index]);
            if room == 0 || group.count() == 0 || run.nearest(group.at[0], group.at[1]) >= 92. {
                continue;
            }
            let section = n % self.armies[index].lanes();
            let count = group.count().min(room as u32);
            let handed = self.muster(run, side, section, group.at, count, false);
            self.theater.groups[n].depart(handed);
            live[index] += handed as usize;
        }
        let mut casualties = [0u32; MAX_SECTIONS * 2];
        for n in 0..self.theater.groups.len() {
            let group = self.theater.groups[n];
            if group.count() == 0 {
                continue;
            }
            let (side, at, goal) = (group.side, group.at, group.goal);
            let enemy = self
                .theater
                .groups
                .iter()
                .enumerate()
                .filter(|(_, reserve)| reserve.side != side && reserve.count() > 0 && apart(reserve.at, at) < 52.)
                .min_by(|(_, a), (_, b)| apart(a.at, at).total_cmp(&apart(b.at, at)))
                .map(|(id, reserve)| (id, reserve.at));
            if let Some((id, other)) = enemy {
                let from = [at[0], run.floor(at[0], at[1]) + 1.3, at[1]];
                let to = [other[0], run.floor(other[0], other[1]) + 1.3, other[1]];
                if !self.obscured(from, to) && self.parapet(from, to).is_none() && Self::sight_past(run, from, to, None)
                {
                    if group.fires <= self.t {
                        if self.theater.random.draw() < 0.18 * f64::from(group.count()) {
                            casualties[id] += 1;
                        }
                        self.theater.groups[n].fired = self.t;
                        self.theater.groups[n].target = other;
                        self.theater.groups[n].fires = self.t + 4. + self.theater.random.draw() * 4.;
                    }
                    continue;
                }
            }
            let stand = self.posts[goal].at;
            if apart(at, stand) < 8. {
                if self.secure(side, goal) && self.posts[goal].near[side.other() as usize] == 0. {
                    let step = if side == Side::Ours { 1 } else { 4 };
                    self.theater.groups[n].goal = (goal + step) % 5;
                }
                continue;
            }
            if let Some(land) = run.land.as_ref() {
                let next = land.along_road(&self.roads[goal], at).unwrap_or(stand);
                let next = self.field_detour(run, at, next, land.height(at[0], at[1]));
                let pace = crate::maths::min(1.7 + (n % 5) as f64 * 0.14, apart(at, next));
                let part = pace / max(0.01, apart(at, next));
                self.theater.groups[n].from = at;
                self.theater.groups[n].moved = self.t;
                let moved: [f64; 2] = core::array::from_fn(|i| at[i] + (next[i] - at[i]) * part);
                let clear = |point: [f64; 2]| {
                    land.passable(point[0], point[1], 0.38)
                        && land.straight(at, point, 0.38)
                        && self.field_clear(run, at, point, land.height(at[0], at[1]))
                        && Self::off_hulls(run, point)
                        && !self.theater.groups.iter().enumerate().any(|(j, other)| {
                            j != n
                                && other.count() > 0
                                && apart(other.at, point) < 3.8
                                && apart(other.at, at) > apart(other.at, point)
                        })
                };
                if clear(moved) {
                    self.theater.groups[n].at = moved;
                } else {
                    let sign = if n % 2 == 0 { 1. } else { -1. };
                    let side_step =
                        |offset: f64| [at[0] + (moved[1] - at[1]) * offset, at[1] - (moved[0] - at[0]) * offset];
                    if let Some(next) = [side_step(sign), side_step(-sign)].into_iter().find(|&point| clear(point)) {
                        self.theater.groups[n].at = next;
                    }
                }
            }
        }
        for (reserve, loss) in self.theater.groups.iter_mut().zip(casualties) {
            let loss = loss.min(reserve.count());
            reserve.depart(loss);
            let a = &mut self.armies[reserve.side as usize];
            a.strength = max(0., a.strength - f64::from(loss));
        }
    }

    /// A direct strike reaches individual positions in a formation. Materialised troops
    /// have already left the group and are struck by the ordinary charge logic instead.
    pub(crate) fn shell_sections(&mut self, run: &Run, side: Side, at: [f64; 3], charge: &Charge) {
        let mut dead = 0;
        for reserve in &mut self.theater.groups {
            if reserve.side == side || reserve.count() == 0 || apart(reserve.at, [at[0], at[2]]) > charge.edge + 7. {
                continue;
            }
            let hit = reserve
                .files(self.posts[reserve.goal].at, self.t)
                .filter(|&(_, [x, z])| {
                    let dist = hypot(&[at[0] - x, (at[1] - run.soil(x, z) - 1.) * 0.5, at[2] - z]);
                    charge.harm(dist) >= 3.
                })
                .fold(0, |mask, (bit, _)| mask | bit);
            reserve.alive &= !hit;
            dead += hit.count_ones();
        }
        let army = &mut self.armies[side.other() as usize];
        army.strength = max(0., army.strength - f64::from(dead));
    }
}

impl Group {
    pub(in crate::conquest) fn count(self) -> u32 {
        self.alive.count_ones()
    }

    // Only untargeted losses and handoffs leave in file order. Aimed fire always
    // clears exactly the occupied position intersected by the ray or blast.
    fn depart(&mut self, n: u32) {
        for _ in 0..n {
            self.alive &= self.alive - 1;
        }
    }

    /// Same formation and clock used by conquestReserve.ts. The room resolves the exact
    /// member under the reticle, including while the section is between half-second orders.
    fn files(self, post: [f64; 2], t: f64) -> impl Iterator<Item = (u8, [f64; 2])> {
        let elapsed = crate::maths::unit((t - self.moved) * 2.);
        let [x, z] = core::array::from_fn(|i| self.from[i] + (self.at[i] - self.from[i]) * elapsed);
        let aim = if self.fired >= 0. && t - self.fired < 1. {
            self.target
        } else if elapsed < 1. && apart(self.from, self.at) > 0.01 {
            self.at
        } else {
            post
        };
        let yaw = libm::atan2(aim[0] - x, z - aim[1]);
        let (sine, cosine) = (libm::sin(yaw), libm::cos(yaw));
        (0..4u8).filter(move |&i| self.alive & (1 << i) != 0).map(move |i| {
            let across = [0., 1.31, -1.31, 2.04][i as usize];
            let back = 1.24 * f64::from(i);
            (1 << i, [x + cosine * across - sine * back, z + sine * across + cosine * back])
        })
    }
}

impl Run {
    pub(crate) fn reserve_target(&self, mut limit: f64) -> Option<((usize, u8), crate::fire::Struck)> {
        let crate::operation::Operation::Conquest(fight) = self.operation.as_deref()? else { return None };
        if fight.theater.groups.is_empty() {
            return None;
        }
        let mut best = None;
        let land = self.land.as_ref()?;
        limit = min(limit, 390.);
        for (id, reserve) in fight.theater.groups.iter().enumerate() {
            if reserve.side != Side::Theirs
                || reserve.count() == 0
                || self.near(reserve.at[0], reserve.at[1]) > limit + 8.
            {
                continue;
            }
            for (bit, [x, z]) in reserve.files(fight.posts[reserve.goal].at, fight.t) {
                let Some((across, dist, h, _)) = self.sight(x, z) else { continue };
                if across.abs() > 0.42 || dist >= limit || !land.passable(x, z, 0.32) {
                    continue;
                }
                let feet = self.footing(x, z);
                if !(feet..=feet + 1.86).contains(&h) {
                    continue;
                }
                best =
                    Some(((id, bit), crate::fire::Struck { dist, part: None, shield: false, point: Some([x, h, z]) }));
                limit = dist;
            }
        }
        best
    }

    /// Called only after the shot clears walls, terrain, vehicles and destructible cover.
    /// This soldier now has an actual magazine, health, hit reaction and casualty record.
    pub(crate) fn commit_reservist(&mut self, (id, bit): (usize, u8), at: [f64; 2]) -> usize {
        let index = self.host.len();
        self.with_operation(|op, run| {
            if let crate::operation::Operation::Conquest(fight) = op {
                let reserve = &mut fight.theater.groups[id];
                reserve.alive &= !bit;
                let section = id % fight.armies[Side::Theirs as usize].lanes();
                fight.join_line(run, Side::Theirs, section, at, 0.);
            }
        });
        index
    }
}
