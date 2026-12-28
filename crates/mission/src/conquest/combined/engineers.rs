//! Engineers put their rifles away and work on site. Loss of the engineer, movement of a hull or
//! suppression breaks the job. A wreck can be stripped for spares, never made into a fresh tank.
mod obstacles;
use super::*;
use crate::operation::Operation;

const CLOUD: f64 = 5.5;
const REACH: f64 = 2.7;
const WELD: f64 = 3.8;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Smoke {
    pub(super) until: f64,
    at: Position,
    side: Side,
    id: u32,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Obstruction {
    at: Point,
    yaw: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Barrier {
    at: Position,
    yaw: f64,
    id: u32,
    side: Side,
    post: usize,
    hp: u32,
    until: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
enum Work {
    Clear,
    Mend(u32),
    Strip(u32),
    Restore(usize),
    Dig(usize),
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Job {
    id: u32,
    work: Work,
    stand: Point,
    to: Point,
    started: Option<f64>,
    timeout: f64,
}

impl Job {
    const fn duration(self) -> f64 {
        match self.work {
            Work::Clear => 5.,
            Work::Mend(_) => WELD,
            Work::Strip(_) => 3.,
            Work::Restore(_) => 4.5,
            Work::Dig(_) => 2.6,
        }
    }
}

fn nearest(from: Point, to: Point, here: Point) -> f64 {
    let [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    unit(((here[0] - from[0]) * dx + (here[1] - from[1]) * dz) / max(0.001, dx * dx + dz * dz))
}

impl Run {
    pub(crate) fn smoke_between(&self, from: Position, to: Position) -> bool {
        matches!(self.operation.as_deref(), Some(Operation::Conquest(fight)) if fight.obscured(from, to))
    }
}

impl Conquest {
    pub(in crate::conquest) fn obscured(&self, from: Position, to: Position) -> bool {
        self.combined.smoke.iter().any(|cloud| {
            let [x, y, z] = cloud.at;
            let share = nearest(flat(from), flat(to), [x, z]);
            let delta: Position = core::array::from_fn(|i| to[i] - from[i]);
            let [dx, dy, dz] = delta;
            let above = from[1] + dy * share - y;
            (-1. ..6.).contains(&above)
                && (dx * dx + dz * dz) > 3. * 3.
                && apart([from[0] + share * dx, from[2] + share * dz], [x, z]) < CLOUD
        })
    }

    pub(in crate::conquest) fn wreck_smoke(&mut self, id: u32, side: Side, at: Position) {
        if !self.theater.enabled {
            return;
        }
        self.combined.smoke.push(Smoke { id, side, at, until: self.t + 16. });
        if self.combined.bridge.is_none() && self.crossings.iter().any(|cross| apart(cross.at, flat(at)) < 12.) {
            self.close_crossing(flat(at));
        }
    }

    /// The same wreckage blocks vehicles on this level. A tunnel underneath remains usable.
    pub(crate) fn road_blockage(&self, run: &Run, id: u32) -> Option<([f64; 2], f64)> {
        let bridge = self.combined.bridge?;
        let car = run.vehicle(id)?;
        let [x, z] = bridge.at;
        (apart([car.x, car.z], bridge.at) < 12. && (car.y - run.soil(x, z)).abs() < 1.8)
            .then_some((bridge.at, bridge.yaw))
    }

    pub(in crate::conquest) fn bridge_blocked(&self) -> bool {
        self.combined.bridge.is_some()
    }

    pub(in crate::conquest) fn crossing_repaired(&self) -> bool {
        self.combined.reopened && !self.bridge_blocked()
    }

    fn close_crossing(&mut self, at: Point) {
        let yaw = bearing(self.posts[0].at, self.posts[self.posts.len() - 1].at);
        self.combined.bridge = Some(Obstruction { at, yaw });
    }

    /// Pass the obstruction into the same search the drivers use to route around an impassable lane.
    pub(in crate::conquest) fn lane_hazard(&self, from: Point, to: Point) -> Option<Point> {
        let spot = self.combined.bridge?.at;
        let share = nearest(from, to, spot);
        let by = core::array::from_fn(|i| from[i] + (to[i] - from[i]) * share);
        (apart(spot, by) < 14. && apart(spot, from) < 58.).then_some(spot)
    }

    pub(super) fn survey(&mut self, run: &Run) {
        if self.t < self.combined.scan {
            return;
        }
        self.combined.scan = self.t + 0.4;
        if !self.combined.surveyed {
            self.combined.surveyed = true;
            if self.theater.scars & (1 << 19) != 0 {
                let middle = self.posts[self.posts.len() / 2].at;
                self.close_crossing(self.crossings.first().map_or(middle, |cross| cross.at));
            }
        }
        self.combined.barriers.retain(|wall| {
            let [x, y, z] = wall.at;
            wall.hp > 0
                && wall.until > self.t
                && (run.soil(x, z) - y).abs() < 0.24
                && !run.vehicles.iter().any(|car| car.gap(x, z) < 0.7)
        });
    }

    pub(in crate::conquest) fn crater_damage(&mut self, pit: &crate::destruction::Pit) {
        let at = [pit.x, pit.z];
        self.combined.barriers.retain(|wall| apart(flat(wall.at), at) > pit.radius + 1.);
        if pit.radius >= 2.5
            && !self.bridge_blocked()
            && self.crossings.iter().any(|cross| apart(cross.at, at) < pit.radius + 8.)
        {
            self.close_crossing(at);
        }
    }

    /// Cover applies only from the protected side of a wall and inside its width. A flanker can
    /// shoot straight round the end. A defender stepping out loses the protection immediately.
    pub(in crate::conquest) fn parapet(&self, from: Position, to: Position) -> Option<usize> {
        self.combined.barriers.iter().position(|wall| {
            let [x, y, z] = wall.at;
            if wall.hp == 0 || apart([x, z], flat(to)) > 3.6 || (to[1] - y).abs() > 1.8 {
                return false;
            }
            let [sin, cos] = [libm::sin(wall.yaw), libm::cos(wall.yaw)];
            let signed = |point: Position| (point[0] - x) * sin - (point[2] - z) * cos;
            let (ahead, behind) = (signed(from), signed(to));
            if ahead <= 0. || behind >= 0. {
                return false;
            }
            let share = -behind / (ahead - behind);
            let hit: Position = core::array::from_fn(|i| to[i] + (from[i] - to[i]) * share);
            ((hit[0] - x) * cos + (hit[2] - z) * sin).abs() < 1.5 && hit[1] - y < 1.7
        })
    }

    pub(in crate::conquest) fn chip(&mut self, run: &mut Run, index: usize) {
        let wall = &mut self.combined.barriers[index];
        wall.hp = wall.hp.saturating_sub(1);
        let [x, y, z] = wall.at;
        run.burst([x, y + 0.8, z], "#c7ae82", if wall.hp == 0 { 12 } else { 3 }, 2.);
    }

    pub(in crate::conquest) fn shell_damage(&mut self, at: Position) {
        self.combined
            .barriers
            .retain(|wall| hypot(&[wall.at[0] - at[0], wall.at[1] - at[1], wall.at[2] - at[2]]) > 5.5);
    }

    fn pick_job(&self, run: &Run, side: Side, given_up: Option<Job>) -> Option<Job> {
        let land = run.land.as_deref()?;
        let find = |work, to: Point, stop: f64| {
            if given_up.is_some_and(|job| job.work == work) {
                return None;
            }
            self.soldiers(run, side)
                .filter_map(|foe| {
                    let here = [foe.x, foe.z];
                    let distance = apart(here, to);
                    if distance > 24. || !ready(foe) || self.handling_gun(foe.id) {
                        return None;
                    }
                    let stand =
                        core::array::from_fn(|i| to[i] + (here[i] - to[i]) * min(1., stop / max(0.01, distance)));
                    if !land.free(stand[0], stand[1], 0.45)
                        || !land.straight(here, stand, 0.45)
                        || !land.sees(
                            &run.damage,
                            [foe.x, run.soles(foe) + 1., foe.z],
                            [to[0], run.soil(to[0], to[1]) + 1., to[1]],
                        )
                        || self.incoming(side, stand).is_some()
                    {
                        return None;
                    }
                    Some((distance, Job { id: foe.id, work, stand, to, started: None, timeout: self.t + 13. }))
                })
                .min_by(|a, b| a.0.total_cmp(&b.0))
                .map(|(_, job)| job)
        };
        if let Some(bridge) = self.combined.bridge
            && let Some(job) = find(Work::Clear, bridge.at, 1.8)
        {
            return Some(job);
        }
        for (i, post) in self.posts.iter().enumerate() {
            if post.holder == Some(side)
                && self.theater.damaged & (1 << i) != 0
                && let Some(job) = find(Work::Restore(i), post.at, 1.8)
            {
                return Some(job);
            }
        }
        for car in &run.vehicles {
            if !car.fielded || self.deserted(car.id) || car.motion.speed.abs() > 1. || self.left(car.id) && car.alive()
            {
                continue;
            }
            let work = if !car.alive() {
                Work::Strip(car.id)
            } else if car.hp > 0. && car.hp < 0.54 * car.full && car.hostile == (side == Side::Theirs) {
                Work::Mend(car.id)
            } else {
                continue;
            };
            if let Some(job) = find(work, [car.x, car.z], car.frame.size()[2] + 0.8) {
                return Some(job);
            }
        }
        for (i, post) in self.posts.iter().enumerate() {
            if self.clear_post(side, i)
                && !self.combined.barriers.iter().any(|wall| wall.post == i)
                && let Some(enemy) = self
                    .posts
                    .iter()
                    .filter(|other| other.holder != Some(side))
                    .min_by(|a, b| apart(a.at, post.at).total_cmp(&apart(b.at, post.at)))
            {
                let yaw = bearing(post.at, enemy.at);
                let to = [post.at[0] + 6. * libm::sin(yaw), post.at[1] - 6. * libm::cos(yaw)];
                if land.free(to[0], to[1], 1.55)
                    && Self::off_hulls(run, to)
                    && let Some(job) = find(Work::Dig(i), to, 1.5)
                {
                    return Some(job);
                }
            }
        }
        None
    }

    pub(super) fn field_work(&mut self, run: &mut Run, side: Side) {
        let i = side as usize;
        if self.t < 5. || self.t < self.combined.next_job[i] {
            return;
        }
        let Some(mut job) = self.combined.jobs[i].take() else {
            let given_up = self.combined.given_up[i].take();
            self.combined.jobs[i] = self.pick_job(run, side, given_up);
            self.combined.next_job[i] = self.t + 0.5;
            return;
        };
        self.combined.next_job[i] = self.t + 0.85;
        if self.t > job.timeout {
            self.combined.given_up[i] = Some(job);
            return;
        }
        let Some(foe) = self.soldiers(run, side).find(|foe| foe.id == job.id && ready(foe)) else { return };
        let here = [foe.x, foe.z];
        if self.incoming(side, here).is_some() {
            return;
        }
        let valid = match job.work {
            Work::Clear => self.combined.bridge.is_some_and(|bridge| bridge.at == job.to),
            Work::Mend(id) | Work::Strip(id) => run.vehicle(id).is_some_and(|car| {
                car.alive() == matches!(job.work, Work::Mend(_))
                    && apart(job.to, [car.x, car.z]) < 1.
                    && (!car.alive() || car.hp > 0. && car.struck.is_none_or(|when| run.t - when > 0.45))
            }),
            Work::Restore(post) => self.posts[post].holder == Some(side) && self.theater.damaged & (1 << post) != 0,
            Work::Dig(post) => self.posts[post].holder == Some(side) && Self::off_hulls(run, job.to),
        };
        if !valid {
            return;
        }
        let near = apart(here, job.stand) < 0.9
            && match job.work {
                Work::Mend(id) | Work::Strip(id) => {
                    run.vehicle(id).is_some_and(|car| car.gap(foe.x, foe.z) < REACH + 1.)
                }
                _ => apart(here, job.to) <= REACH,
            }
            && (run.soles(foe) - run.soil(job.to[0], job.to[1])).abs() < 2.;
        if !near {
            job.started = None;
        } else if self.t - *job.started.get_or_insert(self.t) >= job.duration() {
            self.complete(run, side, job);
            self.combined.next_job[i] = self.t + 5.;
            return;
        }
        self.combined.next_job[i] = self.t;
        self.combined.jobs[i] = Some(job);
    }

    fn complete(&mut self, run: &mut Run, side: Side, job: Job) {
        let index = side as usize;
        match job.work {
            Work::Restore(post) => self.theater.damaged &= !(1 << post),
            Work::Clear => {
                self.combined.bridge = None;
                self.combined.reopened = true;
            }
            Work::Mend(id) => self.mend_hull(run, id),
            Work::Strip(id) => {
                run.vehicles.retain(|car| car.id != id);
                self.combined.smoke.retain(|cloud| cloud.id != id);
                self.combined.salvage[index] += 1;
                self.supply(side, 2.);
            }
            Work::Dig(post) => {
                let yaw = bearing(self.posts[post].at, job.to);
                run.n += 1;
                self.combined.barriers.push(Barrier {
                    id: run.n,
                    post,
                    side,
                    yaw,
                    at: floor(run, job.to),
                    hp: 9,
                    until: self.t + 90.,
                });
            }
        }
        if matches!(job.work, Work::Restore(_) | Work::Clear | Work::Mend(_)) {
            self.combined.repairs[index] += 1;
        }
        run.sound_at("supply", job.to[0], job.to[1]);
        run.burst(floor(run, job.to), "#ffcf92", 8, 3.);
    }

    pub(in crate::conquest) fn under_repair(&self, id: u32) -> bool {
        self.combined.jobs.iter().flatten().any(|job| job.work == Work::Mend(id))
    }

    pub(super) fn work_site(&self, id: u32) -> Option<(Point, Point)> {
        let job = self.combined.jobs.iter().flatten().find(|job| job.id == id)?;
        Some((job.stand, job.to))
    }

    pub(super) fn write_field(&self, out: &mut Writer<'_>, run: &Run) {
        for wall in &self.combined.barriers {
            Asset {
                kind: "barrier",
                side: wall.side,
                id: wall.id,
                at: wall.at,
                target: wall.at,
                yaw: wall.yaw,
                hp: f64::from(wall.hp) / 9.,
                action: 0,
                eta: wall.until - self.t,
            }
            .write(out);
        }
        for cloud in &self.combined.smoke {
            Asset {
                kind: "smoke",
                side: cloud.side,
                id: cloud.id,
                at: cloud.at,
                target: cloud.at,
                yaw: 0.,
                hp: (cloud.until - self.t) / 16.,
                action: 0,
                eta: cloud.until - self.t,
            }
            .write(out);
        }
        if let Some(bridge) = self.combined.bridge {
            let at = floor(run, bridge.at);
            Asset {
                kind: "closure",
                side: Side::Ours,
                id: 0,
                at,
                target: at,
                yaw: bridge.yaw,
                hp: 1.,
                action: 3,
                eta: 0.,
            }
            .write(out);
        }
        for side in Side::BOTH {
            let Some(job) = self.combined.jobs[side as usize] else { continue };
            let Some(foe) = self.soldiers(run, side).find(|foe| foe.id == job.id) else { continue };
            Asset {
                kind: "repair",
                side,
                id: job.id,
                at: [foe.x, run.soles(foe), foe.z],
                target: floor(run, job.to),
                yaw: bearing([foe.x, foe.z], job.to),
                hp: foe.hp / foe.full,
                action: if job.started.is_some() { 4 } else { 0 },
                eta: job.duration() - (self.t - job.started.unwrap_or(self.t)),
            }
            .write(out);
        }
    }
}
