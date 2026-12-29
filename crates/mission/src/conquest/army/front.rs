//! A patrol crosses the supply line, takes a flank or moves to support a sighting. The rendezvous is an
//! intermediate order on the way to a post. It never takes a flag, pays tickets or grants a spawn.

use super::{CIRCLE, Conquest, Run, SQUAD, Side, Writer, apart};
use crate::conquest::Post;
use crate::land::Land;
use crate::maths::{clamp, max, min};
use crate::tables::Gun;
use alloc::vec::Vec;

type Point = [f64; 2];

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Crossing {
    pub(crate) at: Point,
    /// The central gap, either flank, then the two supply routes.
    sector: usize,
}

#[cfg(test)]
impl Crossing {
    pub(crate) fn sector(&self) -> usize {
        self.sector
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Patrol {
    pub(super) route: usize,
    until: f64,
    arrived: Option<f64>,
    support: bool,
}

fn centre(posts: &[Post], side: Option<Side>, fallback: Point) -> Point {
    let mut sum = [0.; 2];
    let mut count = 0.;
    for post in posts.iter().filter(|post| post.holder == side) {
        sum = [sum[0] + post.at[0], sum[1] + post.at[1]];
        count += 1.;
    }
    if count > 0. { sum.map(|n| n / count) } else { fallback }
}

/// One bake per usable route, shared by the two armies. Look around each proposed bend for dry, reachable
/// ground with room to disperse. Reject a bend which would take the section straight back into a post.
pub(crate) fn crossings(posts: &[Post], land: &Land) -> Vec<Crossing> {
    let home = centre(posts, Some(Side::Ours), posts[0].at);
    let away = centre(posts, Some(Side::Theirs), posts[posts.len() - 1].at);
    let long = apart(home, away);
    if long < 90. {
        return Vec::new();
    }
    let [x, z] = centre(posts, None, [(home[0] + away[0]) * 0.5, (home[1] + away[1]) * 0.5]);
    let [dx, dz] = [(away[0] - home[0]) / long, (away[1] - home[1]) / long];
    let width = clamp(long * 0.28, 80., 130.);
    let bend = |side: f64| [x + dz * width * side, z - dx * width * side];
    let supply = |point: Point| [(x + point[0]) * 0.5, (z + point[1]) * 0.5];
    let mut routes: Vec<Crossing> = Vec::new();
    for (sector, here) in [[x, z], bend(1.), bend(-1.), supply(home), supply(away)].into_iter().enumerate() {
        let mut best = (f64::NEG_INFINITY, None);
        for i in 0..96 {
            let angle = 2.4 * f64::from(i);
            let out = 0.88 * f64::from(i);
            let at @ [east, south] = [here[0] + out * libm::cos(angle), here[1] + out * libm::sin(angle)];
            if posts.iter().any(|point| apart(point.at, at) < 55.)
                || routes.iter().any(|point| apart(point.at, at) < 72.)
                || !land.free(east, south, 1.)
                || !land.reaches(east, south)
                || land.past(east, south).is_some()
            {
                continue;
            }
            let mut room = 0.;
            let mut cover = 0.;
            for (a, b) in [(1., 0.), (0., 1.), (-1., 0.), (0., -1.)] {
                if land.straight(at, [east + a * 6., south + b * 6.], 0.45) {
                    room += 1.;
                    if !land.straight(at, [east + a * 14., south + b * 14.], 0.45) {
                        cover += 1.;
                    }
                }
            }
            let score = room * 4. + min(2., cover) * 12. - out;
            if room >= 2. && score > best.0 {
                best = (score, Some(at));
            }
        }
        if let Some(at) = best.1 {
            routes.push(Crossing { at, sector });
        }
    }
    routes
}

impl Conquest {
    fn patrol_road(&self, route: usize) -> usize {
        self.posts.len() + 1 + route
    }

    pub(super) fn opening_route(&self, id: usize) -> Option<Patrol> {
        if self.level < 2 || id == 0 || id > if self.level == 2 { 1 } else { 2 } {
            return None;
        }
        let route = self.crossings.iter().position(|point| point.sector == id).or_else(|| {
            let missing = (1..id).filter(|i| !self.crossings.iter().any(|point| point.sector == *i)).count();
            self.crossings
                .iter()
                .enumerate()
                .filter(|(_, point)| !matches!(point.sector, 1 | 2))
                .nth(missing)
                .map(|(i, _)| i)
        })?;
        Some(Patrol { route, until: 35., arrived: None, support: false })
    }

    /// No knowledge of unseen enemies. Reports decay, and never substitute for a soldier's own firing check.
    #[cfg_attr(target_arch = "wasm32", inline(never))]
    pub(super) fn reports(&self, run: &Run, side: Side, to: Point) -> f64 {
        self.soldiers(run, side)
            .filter_map(|man| man.march?.report)
            .filter(|&(at, when)| run.t - when < 4. && apart(at, to) < 65.)
            // A defence of the flag is not a new skirmish at the next bend.
            .filter(|&(at, _)| self.posts.iter().all(|post| apart(at, post.at) > CIRCLE + 10.))
            .take(3)
            .count() as f64
    }

    pub(in crate::conquest) fn pressing(&self, side: Side, id: usize, road: usize) -> bool {
        let team = &self.army(side).sections[id];
        self.won.is_none()
            && team.patrol.is_none()
            && team.count >= 2
            && team
                .push
                .is_some_and(|(post, until, first)| post == road && self.t < until && (self.t % 6. < 3.) == first)
            && self.posts.get(road).is_some_and(|post| post.holder != Some(side) || self.responds(side) && post.slips())
    }

    /// A section in the middle of a capture can be spread over a wall or filled out from
    /// a distant post. Use the actual people in the ring, not the average of their positions.
    pub(super) fn committed(&self, run: &Run, side: Side, id: usize) -> Option<usize> {
        let army = self.army(side);
        if army.sections[id].count == 0 || self.won.is_some() {
            return None;
        }
        self.posts.iter().position(|post| {
            post.near[side as usize] > 0.
                && (post.holder != Some(side) || post.slips() || post.near[side.other() as usize] > 0.)
                && self.soldiers(run, side).any(|man| {
                    man.march.is_some_and(|march| march.section == id && march.patient.is_none())
                        && apart([man.x, man.z], post.at) < CIRCLE
                })
        })
    }

    /// A visible fight on the active objective can call for relief immediately. Once the flag
    /// changes hands the alarm lasts only until its new garrison is established.
    fn threatened(&self, run: &Run, i: usize) -> bool {
        let post = &self.posts[i];
        if post.holder == Some(Side::Ours) {
            return !post.established(self.t);
        }
        post.slips() || post.near[0] > 0. || run.standing_within(post.at[0], post.at[1], CIRCLE) > 0
    }

    /// The last garrison takes precedence over an ongoing counteroffensive. Use the same target
    /// for the next available reserves when the patrols have nobody to spare.
    fn priority_post(&self, run: &Run, side: Side) -> Option<usize> {
        if !self.responds(side) {
            return None;
        }
        let mut home = self.posts.iter().enumerate().filter(|(_, post)| post.holder == Some(side));
        if let Some((i, _)) = home.next()
            && home.next().is_none()
            && self.threatened(run, i)
        {
            return Some(i);
        }
        self.counter_post().filter(|&i| self.posts[i].holder != Some(side) || self.threatened(run, i))
    }

    pub(super) fn relief_goal(&self, run: &Run, side: Side, id: usize) -> usize {
        let army = self.army(side);
        let section = &army.sections[id];
        if let Some(post) = self.priority_post(run, side)
            && self.theater.fleetfall() != Some(post)
            && self.committed(run, side, id).is_none()
            && (section.count == 0
                || section.goal == post
                || self.posts[section.goal].holder != Some(side)
                || !self.threatened(run, section.goal))
            && self.column(side, id, post) < 2
        {
            return post;
        }
        self.goal(run, side, id)
    }

    /// Pair the nearest available sections. Save the last foothold first. If it falls, keep
    /// a pair together on the shortest way back to a flag, even during a full sweep.
    pub(super) fn counterattack(&self, run: &Run, side: Side) -> Option<(usize, [usize; 2])> {
        let army = self.army(side);
        if self.won.is_some() || self.outcome.is_some() || army.sections.len() < 3 {
            return None;
        }
        let responds = self.responds(side);
        let held = self.posts.iter().filter(|post| post.holder == Some(side)).count();
        let last = self.needed(run, side, self.posts.len());
        let start = match (responds, self.level) {
            (false, _) => 55.,
            (true, 1) => 26.,
            _ => 20.,
        };
        let routine = self.t >= start && held * 2 <= self.posts.len();
        if !responds && (!routine || last) {
            return None;
        }
        let land = run.land.as_deref()?;
        let priority = self.priority_post(run, side);
        let mut best = ((true, true, f64::INFINITY), None);
        for (i, post) in self.posts.iter().enumerate() {
            let own = post.holder == Some(side);
            if responds && (self.theater.fleetfall() == Some(i) || last && held == 1 && !own) {
                continue;
            }
            let urgent =
                responds && (priority == Some(i) || last || self.objective_target(i) && self.threatened(run, i));
            if !urgent && (!routine || own) {
                continue;
            }
            let mut two = [(f64::INFINITY, usize::MAX); 2];
            for (id, team) in army.sections.iter().enumerate() {
                if team.count < 2
                    || team.patrol.is_some()
                    || self.committed(run, side, id).is_some_and(|held| held != i)
                    // Keep a section already sending relief to a different threatened garrison on task.
                    || responds && team.goal != i && self.posts[team.goal].holder == Some(side)
                        && self.threatened(run, team.goal)
                {
                    continue;
                }
                let road = land.by_road(&self.roads[i], team.at);
                let gap = min(road, apart(team.at, post.at) * 1.6);
                let far = gap - if team.goal == i { 32. } else { 0. };
                if far < two[0].0 {
                    two[1] = two[0];
                    two[0] = (far, id);
                } else if far < two[1].0 {
                    two[1] = (far, id);
                }
            }
            let score = two[0].0 + two[1].0 - if post.near[side as usize] > 0. { 70. } else { 0. };
            let rank = (priority != Some(i), !urgent, score);
            if score.is_finite() && rank < best.0 {
                best = (rank, Some((i, [two[0].1, two[1].1])));
            }
        }
        best.1
    }

    /// Keep a base of manoeuvre on the posts. Take a screen off the line for a threatened last spawn,
    /// when outnumbered on a slipping post or when the section is down to a lone survivor.
    pub(super) fn needed(&self, run: &Run, side: Side, goal: usize) -> bool {
        let held = self.posts.iter().filter(|point| point.holder == Some(side)).count();
        held == 0
            || self.posts.iter().enumerate().any(|(i, point)| {
                if point.holder != Some(side) || !point.slips() {
                    return false;
                }
                let mut present = point.near;
                present[0] += f64::from(run.standing_within(point.at[0], point.at[1], CIRCLE)) * SQUAD;
                held == 1 || i == goal && present[side as usize] < present[side.other() as usize]
            })
    }

    pub(super) fn orders(&mut self, run: &Run, side: Side, id: usize, goal: usize) {
        if let Some(post) = self.field_post(run, side, id, goal) {
            self.armies[side as usize].sections[id].goal = post;
            return;
        }
        let team = &self.army(side).sections[id];
        let recalled = self.won.is_some()
            || team.count < 2
            || self.needed(run, side, goal)
            || self.committed(run, side, id).is_some();
        let mut next = team.patrol;
        let mut assigned = None;
        let mut back = team.back;
        let mut last = team.last;
        if recalled {
            if let Some(previous) = next {
                last = Some(previous.route);
                back = self.t + 15.;
            }
            next = None;
        } else if let Some(mut order) = team.patrol {
            let to = self.crossings[order.route].at;
            let contact = self.reports(run, side, to) > 0.;
            if apart(team.at, to) < 20. || contact && apart(team.at, to) < 48. {
                order.arrived.get_or_insert(self.t);
            }
            let linger = if contact { 22. } else { 7. };
            if self.t >= order.until || order.arrived.is_some_and(|at| self.t - at >= linger) {
                // Keep moving after clearing the corner. Allow another section to take over the watch.
                // Give the survivors enough travel time to actually reach the next fight.
                back = self.t + clamp(apart(team.at, self.posts[goal].at) / 3.8, 15., 48.);
                last = Some(order.route);
                next = None;
            } else {
                order.support = contact;
                // Dorset may turn a quiet patrol towards a new eyewitness report. An occupied
                // crossing, an opening wing or a patrol already on station keeps its orders.
                if !contact
                    && order.arrived.is_none()
                    && self.t >= 35.
                    && self.colours[side as usize] == Gun::Dorset
                    && self.can_direct(run, side, id)
                    && let Some((scout, true)) = self.sortie(run, side, id, team.goal)
                {
                    last = Some(order.route);
                    order = Patrol { until: min(order.until, scout.until), ..scout };
                    assigned = Some(order.route);
                }
                next = Some(order);
            }
        } else if self.t >= back
            && self.t > 3.
            && let Some((patrol, directed)) = self.sortie(run, side, id, goal)
        {
            next = Some(patrol);
            assigned = directed.then_some(patrol.route);
        }
        let section = &mut self.armies[side as usize].sections[id];
        if next.is_some() || section.push.is_some_and(|(post, ..)| post != goal) {
            section.push = None;
        }
        // Keep the intended exit from a flank until it has been reached or recalled.
        if section.patrol.is_none()
            || next.is_none()
            || self.posts.get(section.goal).is_some_and(|post| post.holder == Some(side))
        {
            section.goal = goal;
        }
        (section.patrol, section.last, section.back) = (next, last, back);
        let post = section.goal;
        if let Some(route) = assigned {
            self.direct(side, id, post, Some(route));
        }
    }

    fn sortie(&self, run: &Run, side: Side, id: usize, goal: usize) -> Option<(Patrol, bool)> {
        let army = self.army(side);
        let squad = &army.sections[id];
        let land = run.land.as_deref()?;
        let live = army.sections.iter().enumerate().filter(|(_, team)| team.count > 0);
        let patrols = live.clone().filter(|(other, _)| *other != id).filter_map(|(_, team)| team.patrol);
        let n = live.count();
        if n < 3 || patrols.clone().count() >= n / 2 || self.army(side).worn(0.12) {
            return None;
        }
        let target = self.posts[goal].at;
        // A capture under way has priority. Let another section sweep round the defenders instead.
        if self.posts.iter().any(|point| {
            apart(squad.at, point.at) < 16. && (point.holder != Some(side) || point.near[side.other() as usize] > 0.)
        }) {
            return None;
        }
        let mut best = (f64::NEG_INFINITY, None);
        let doctrine = self.can_direct(run, side, id).then_some(self.colours[side as usize]);
        for (route, crossing) in self.crossings.iter().enumerate() {
            let road = self.roads.get(self.patrol_road(route))?;
            let at = crossing.at;
            let far = land.by_road(road, squad.at);
            let sighted = self.reports(run, side, at);
            let occupied = patrols.clone().filter(|point| point.route == route).count();
            if !(22. ..=310.).contains(&far) || occupied >= 1 && (sighted < 2. || occupied >= 2) {
                continue;
            }
            let detour = max(0., far + apart(at, target) - apart(squad.at, target));
            // A quiet patrol cannot turn all the way back across its own front.
            if sighted == 0. && (detour > 120. || squad.last == Some(route) && self.t < squad.back + 18.) {
                continue;
            }
            let flank = crossing.sector == 1 || crossing.sector == 2;
            let fresh = if squad.last == Some(route) { -140. } else { 0. };
            let priority = if flank {
                31.
            } else if crossing.sector == 0 {
                20.
            } else {
                0.
            };
            // Compare the same reachable bends as every other army. A single report weighs more
            // than a wing preference. A scout needs a recent witness close to the proposed bend.
            let preference = match doctrine {
                Some(Gun::Jovian) if flank && occupied == 0 && self.posts[goal].holder != Some(side) => 42.,
                Some(Gun::Dorset) if sighted > 0. && far <= 140. => 58.,
                _ => 0.,
            };
            let score =
                fresh + priority + preference + sighted * 61. - detour * 0.35 - far * 0.6 - 90. * occupied as f64;
            if score > best.0 {
                best = (
                    score,
                    Some((
                        Patrol {
                            route,
                            until: self.t + min(85., 24. + far / 3.5),
                            arrived: None,
                            support: sighted > 0.,
                        },
                        preference > 0.,
                    )),
                );
            }
        }
        best.1
    }

    /// Only our section centres and orders go on the wrist. Never expose a reported target's coordinates.
    pub(crate) fn maneuvers(&self, out: &mut Writer<'_>) {
        out.open("maneuvers", "[");
        for (id, section) in self.army(Side::Ours).sections.iter().enumerate() {
            let Some(order) = section.patrol else { continue };
            if self.won.is_some() || section.count == 0 {
                continue;
            }
            let point = self.crossings[order.route];
            let task = if order.support {
                "support"
            } else if point.sector == 1 || point.sector == 2 {
                "flank"
            } else {
                "screen"
            };
            out.open("", "{");
            out.whole("section", id as u32);
            out.text("task", task);
            out.number("x", section.at[0]);
            out.number("z", section.at[1]);
            out.number("toX", point.at[0]);
            out.number("toZ", point.at[1]);
            out.whole("count", section.count);
            out.whole("post", section.goal as u32);
            out.close("}");
        }
        out.close("]");
    }
}

#[cfg(test)]
mod tests;
