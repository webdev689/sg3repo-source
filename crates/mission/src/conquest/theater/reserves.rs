//! Distant sections trade fire and advance twice a second. Each section commits real soldiers
//! near the squad. Shots and blasts reach the second line even when the active line is full.
use super::{Conquest, Run, Side, apart, max};
use crate::conquest::RESERVE_RADIUS;
use crate::maths::{hypot, min};
use crate::operation::Operation;
use crate::ordnance::blast::vertical_gap;
use crate::ordnance::sight::meets;
use alloc::vec::Vec;
const MAX_SECTIONS: usize = 20;
/// The least harm that ends a man of the second line, who has no wounds to carry.
const FELLS: f64 = 3.;
/// How far a section trades fire, metres, and the chance of a loss for each rifle in an exchange.
const TRADES: f64 = 52.;
const LOSSES: f64 = 0.18;
const CHEST: f64 = 1.3;

/// Whom a section has in front of it: another section, or a soldier of the active line by his id.
#[derive(Clone, Copy)]
enum Facing {
    Section(usize),
    Soldier(u32),
}

/// One man of the second line: his section, his place in it as a bit, and where he stands.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Reservist {
    section: usize,
    place: u8,
    at: [f64; 2],
}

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
            let homes: Vec<_> =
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
        let mut felled = Vec::new();
        for n in 0..self.theater.groups.len() {
            let group = self.theater.groups[n];
            if group.count() == 0 {
                continue;
            }
            let (side, at, goal) = (group.side, group.at, group.goal);
            let from = [at[0], run.floor(at[0], at[1]) + CHEST, at[1]];
            let open = |to: [f64; 3]| {
                !self.obscured(from, to) && self.parapet(from, to).is_none() && Self::sight_past(run, from, to, None)
            };
            let sections = self.theater.groups.iter().enumerate();
            let section = sections
                .filter(|(_, reserve)| reserve.side != side && reserve.count() > 0)
                .map(|(id, reserve)| (apart(reserve.at, at), Facing::Section(id), reserve.at))
                .filter(|&(gap, ..)| gap < TRADES)
                .min_by(|a, b| a.0.total_cmp(&b.0))
                .map(|(gap, who, [x, z])| (gap, who, [x, run.floor(x, z) + CHEST, z]));
            let mut line: Vec<_> = self
                .soldiers(run, side.other())
                .map(|foe| (apart([foe.x, foe.z], at), foe.id, [foe.x, run.soles(foe) + CHEST, foe.z]))
                .filter(|&(gap, ..)| gap < TRADES)
                .collect();
            line.sort_by(|a, b| a.0.total_cmp(&b.0));
            line.truncate(4);
            let soldier = line.first().map(|&(gap, id, to)| (gap, Facing::Soldier(id), to));
            let mut near = [section, soldier];
            near.sort_by(|a, b| {
                let gap = |one: &Option<(f64, Facing, [f64; 3])>| one.map_or(f64::INFINITY, |(gap, ..)| gap);
                gap(a).total_cmp(&gap(b))
            });
            if let Some((_, who, to)) = near.into_iter().flatten().find(|&(_, _, to)| open(to)) {
                if group.fires <= self.t {
                    let rifles = line.iter().filter(|&&(_, _, to)| open(to)).count();
                    let hits = self.theater.random.draw() < LOSSES * f64::from(group.count());
                    match who {
                        Facing::Section(id) => casualties[id] += u32::from(hits),
                        Facing::Soldier(id) => {
                            if hits {
                                felled.push((side, id, to));
                            }
                            casualties[n] += u32::from(self.theater.random.draw() < LOSSES * rifles as f64);
                            self.snap_shot(run, side.other(), id, to, from);
                        }
                    }
                    self.theater.groups[n].fired = self.t;
                    self.theater.groups[n].target = [to[0], to[2]];
                    self.theater.groups[n].fires = self.t + 4. + self.theater.random.draw() * 4.;
                }
                continue;
            }
            let stand = self.posts[goal].at;
            let distance = apart(at, stand);
            let arrived = distance < 8.;
            if arrived && self.secure(side, goal) && self.posts[goal].near[side.other() as usize] == 0. {
                let step = if side == Side::Ours { 1 } else { 4 };
                self.theater.groups[n].goal = (goal + step) % 5;
                continue;
            }
            // A section that stops on the near edge plugs the only way in for every file behind it.
            // Fill from the centre out. Once inside, hold where the next step would crowd another file.
            if distance < 2. {
                continue;
            }
            if let Some(land) = run.land.as_ref() {
                let next = self.march_toward(run, land, goal, at, stand, 0.);
                let next = self.field_detour(run, at, next, land.height(at[0], at[1]));
                let pace = crate::maths::min(1.7 + (n % 5) as f64 * 0.14, apart(at, next));
                let part = pace / max(0.01, apart(at, next));
                self.theater.groups[n].from = at;
                self.theater.groups[n].moved = self.t;
                let moved: [f64; 2] = core::array::from_fn(|i| at[i] + (next[i] - at[i]) * part);
                let about_a_post = self.posts.iter().any(|post| apart(at, post.at) < super::post::CIRCLE * 1.5);
                let clear = |point: [f64; 2]| {
                    land.passable(point[0], point[1], RESERVE_RADIUS)
                        && land.straight(at, point, RESERVE_RADIUS)
                        && self.field_clear(run, at, point, land.height(at[0], at[1]))
                        && Self::off_hulls(run, point)
                        && !self.theater.groups.iter().enumerate().any(|(j, other)| {
                            if j == n || other.count() == 0 {
                                return false;
                            }
                            // Close ranks only about a post, with those who leave it too: at the full spacing
                            // a section on its way out and one on its way in stand face to face in the entrance.
                            let spacing = if other.side == side && about_a_post { 1.8 } else { 3.8 };
                            let gap = apart(other.at, point);
                            gap < spacing && apart(other.at, at) > gap
                        })
                };
                // On the post itself each move must make room at the entrance. Allow the front file
                // to take a shorter step or fold around a friend instead of blocking the next section.
                let advances = |point| (!arrived || apart(point, stand) + 0.1 < distance) && clear(point);
                if advances(moved) {
                    self.theater.groups[n].at = moved;
                    continue;
                }
                let sign = if n.is_multiple_of(2) { 1. } else { -1. };
                let (dx, dz) = (moved[0] - at[0], moved[1] - at[1]);
                let steps = [0., 0.4, 0.85, 1.3, 1.55].into_iter().flat_map(|turn| {
                    let (sin, cos) = (libm::sin(turn) * sign, libm::cos(turn));
                    [1., 0.5, 0.25].into_iter().flat_map(move |share| {
                        [sin, -sin].map(|side_sin| {
                            [at[0] + (dx * cos + dz * side_sin) * share, at[1] + (dz * cos - dx * side_sin) * share]
                        })
                    })
                });
                let forward = |&point: &[f64; 2]| apart(point, group.from) > 0.3 && advances(point);
                if let Some(next) = steps.skip(2).find(forward) {
                    self.theater.groups[n].at = next;
                }
            }
        }
        for (reserve, loss) in self.theater.groups.iter_mut().zip(casualties) {
            let loss = loss.min(reserve.count());
            reserve.depart(loss);
            let a = &mut self.armies[reserve.side as usize];
            a.strength = max(0., a.strength - f64::from(loss));
        }
        // The army counts a soldier who falls from the active line itself.
        for (side, id, at) in felled {
            self.cut_down(run, side, id, FELLS, at);
        }
    }

    /// The men of a side's sections within `far` metres of a place, each where he stands in his formation.
    fn ranks(&self, side: Side, at: [f64; 2], far: f64) -> impl Iterator<Item = Reservist> + '_ {
        let near = move |group: &Group| group.side == side && group.count() > 0 && apart(group.at, at) < far + 7.;
        self.theater.groups.iter().enumerate().filter(move |(_, group)| near(group)).flat_map(|(section, group)| {
            let files = group.files(self.posts[group.goal].at, self.t);
            files.map(move |(place, at)| Reservist { section, place, at })
        })
    }

    /// An army's shell takes the men it catches out of a formation, where `harm` says what it does to a man at a point.
    /// Materialised troops have already left the group and are struck by the ordinary charge logic instead.
    pub(crate) fn shell_sections(
        &mut self,
        run: &Run,
        side: Side,
        [x, _, z]: [f64; 3],
        edge: f64,
        harm: &dyn Fn([f64; 3]) -> f64,
    ) {
        let caught = |man: &Reservist| harm([man.at[0], run.soil(man.at[0], man.at[1]) + 1., man.at[1]]) >= FELLS;
        let dead: Vec<_> = self.ranks(side.other(), [x, z], edge).filter(caught).collect();
        for man in &dead {
            self.theater.groups[man.section].alive &= !man.place;
        }
        let army = &mut self.armies[side.other() as usize];
        army.strength = max(0., army.strength - dead.len() as f64);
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
    fn second_line(&self, at: [f64; 2], far: f64) -> impl Iterator<Item = Reservist> + '_ {
        let fight = match self.operation.as_deref() {
            Some(Operation::Conquest(fight)) => Some(fight),
            _ => None,
        };
        fight.into_iter().flat_map(move |fight| fight.ranks(Side::Theirs, at, far))
    }

    /// The first man of the second line a round meets, and how far along `way` in lengths of it, nearer than `limit`.
    pub(crate) fn reserve_on(&self, from: [f64; 3], way: [f64; 3], limit: f64) -> Option<(Reservist, f64)> {
        let (land, mut best) = (self.land.as_ref()?, None);
        let mut limit = min(limit, 390.);
        for man in self.second_line([from[0], from[2]], limit) {
            let [x, z] = man.at;
            // Whoever stands beside the muzzle, or behind it, is not in front of it.
            let ahead = (x - from[0]) * way[0] + (z - from[2]) * way[2] > 0.;
            let near = meets(from, way, [x, self.footing(x, z), z], 0.42, 1.86, limit);
            if let Some(far) = near.filter(|&far| ahead && far < limit && land.passable(x, z, 0.32)) {
                (best, limit) = (Some((man, far)), far);
            }
        }
        best
    }

    /// The same for the gun in the player's hands, whose ranges are along the ground.
    pub(crate) fn reserve_target(&self, limit: f64) -> Option<(Reservist, crate::fire::Struck)> {
        let me = &self.player;
        let way = [libm::sin(me.yaw), libm::tan(me.pitch), -libm::cos(me.yaw)];
        let (man, _) = self.reserve_on([me.x, me.y, me.z], way, limit + 0.42)?;
        // The host's soldiers are ranged to their middles, so he is as well.
        let dist = (man.at[0] - me.x) * way[0] + (man.at[1] - me.z) * way[2];
        if dist >= limit {
            return None;
        }
        let point = Some([man.at[0], me.y + way[1] * dist, man.at[1]]);
        Some((man, crate::fire::Struck { dist, part: None, shield: false, point }))
    }

    /// Called only after the shot clears walls, terrain, vehicles and destructible cover.
    /// This soldier now has an actual magazine, health, hit reaction and casualty record.
    pub(crate) fn commit_reservist(&mut self, man: Reservist) -> usize {
        let index = self.host.len();
        self.with_operation(|op, run| {
            if let Operation::Conquest(fight) = op {
                fight.theater.groups[man.section].alive &= !man.place;
                let section = man.section % fight.armies[Side::Theirs as usize].lanes();
                fight.join_line(run, Side::Theirs, section, man.at, 0.);
            }
        });
        index
    }

    /// A burst of the squad's own guns is aimed fire. Whoever it can reach in the second line joins the full
    /// simulation first, and takes it there as any other soldier does.
    pub(crate) fn commit_caught(&mut self, [x, y, z]: [f64; 3], reach: f64) {
        let Some(land) = self.land.as_deref() else { return };
        let caught = |man: &Reservist| {
            let foot = self.footing(man.at[0], man.at[1]);
            hypot(&[man.at[0] - x, vertical_gap(y, foot, foot + 1.8), man.at[1] - z]) < reach
                && land.sees(&self.damage, [x, y + 0.12, z], [man.at[0], foot + 1.35, man.at[1]])
        };
        let all: Vec<_> = self.second_line([x, z], reach).filter(caught).collect();
        for man in all {
            self.commit_reservist(man);
        }
    }
}
