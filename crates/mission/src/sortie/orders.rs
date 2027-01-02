//! Field assignments reuse the same defenders, inventory, machinery and extraction as an open sweep.
//! The chart supplies locations. Only the room can resolve an escort, confirm a kill or change a task.
use super::{Job, Reader, Sortie, State, Task, Use, Writer, apart};
use crate::aftermath::POWER;
use crate::chores::Chore;
use crate::maths::max;
use crate::rank::Rank;
use crate::run::Run;
use crate::tables::Kind;
use alloc::vec::Vec;

const ORDERS: i32 = 0x4f52_4452;
type Point = [f64; 2];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Order {
    Classic,
    Brood,
    Convoy,
    Battery,
    Garrison,
    Roots,
    Evac,
    Hunt,
}
impl Order {
    /// An unmarked packet starts with a job count and keeps the classic script.
    pub(super) fn read(from: &mut Reader<'_>) -> Option<(Self, u16)> {
        if !from.0.starts_with(&ORDERS.to_le_bytes()) {
            return Some((Self::Classic, from.count(1, 6)?));
        }
        from.whole()?;
        let kinds = [Self::Brood, Self::Convoy, Self::Battery, Self::Garrison, Self::Roots, Self::Evac, Self::Hunt];
        Some((kinds[usize::from(from.count(1, 7)? - 1)], from.count(3, 3)?))
    }

    pub(super) fn matches(self, jobs: &[Job]) -> bool {
        use Task::{Carry, Machine, Nest, Station};
        let tasks = match self {
            Self::Classic => return jobs.iter().all(|job| job.task != Station),
            Self::Brood => [Nest, Nest, Machine],
            Self::Convoy => [Station, Carry, Machine],
            Self::Battery => [Carry, Station, Machine],
            Self::Garrison | Self::Hunt => [Station; 3],
            Self::Roots => [Nest, Nest, Station],
            Self::Evac => [Station, Station, Machine],
        };
        jobs.iter().map(|job| job.task).eq(tasks) && (tasks[0] != Nest || jobs[0].camp != jobs[1].camp)
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(super) struct Detail {
    /// An assignment follows a real unit. It can only switch to the fallback once.
    follow: Option<Point>,
    pub(super) fallback: bool,
    pub(super) target: Option<u32>,
    retry: f64,
    // Best remaining distance by road and when the recovery last made progress.
    stopped: Option<(f64, f64)>,
    pub(super) entry: Option<Point>,
}

impl Detail {
    pub(super) fn stalled(&mut self, now: f64, remaining: f64) -> bool {
        let anchor = self.stopped.get_or_insert((remaining, now));
        if remaining.is_finite() && anchor.0 - remaining >= 2. {
            *anchor = (remaining, now);
        }
        now - anchor.1 >= 60.
    }
}

impl Sortie {
    pub(crate) fn target_killed(&self) -> bool {
        self.order == Order::Hunt && self.detail.target.is_some() && self.jobs[2].state == State::Done
    }

    pub(crate) const fn convoy(&self) -> bool {
        matches!(self.order, Order::Convoy)
    }

    pub(crate) const fn shuttle(&self) -> bool {
        matches!(self.order, Order::Evac)
    }

    pub(crate) const fn battery(&self) -> bool {
        matches!(self.order, Order::Battery)
    }

    fn site(&self, id: usize, job: &Job) -> Point {
        if self.carrying.contains(&Some(id)) {
            job.to
        } else if job.task == Task::Carry {
            job.cell
        } else {
            [job.x, job.z]
        }
    }

    /// The crew covers one approach. It cannot redirect to every objective the squad passes.
    pub(crate) fn escort_to(&self, from: Point) -> Point {
        self.jobs
            .iter()
            .enumerate()
            .filter(|(i, job)| job.state != State::Done && !self.staged(*i) && !self.follows(*i))
            .map(|(i, job)| self.site(i, job))
            .filter(|&at| apart(at, from) >= 28.)
            .min_by(|&a, &b| apart(a, from).total_cmp(&apart(b, from)))
            .unwrap_or([self.exit.x, self.exit.z])
    }

    fn marker(&self, id: usize) -> Option<Point> {
        if self.follows(id) || (self.order == Order::Hunt && id == 2) {
            self.detail.follow
        } else if self.order == Order::Roots && id == 1 {
            self.detail.entry
        } else {
            None
        }
    }

    /// Cover work already in progress, then the nearest available assignment. A moving
    /// rescue has no fixed destination until the fallback station opens.
    pub(crate) fn squad_objective(&self, from: Point) -> Option<Point> {
        self.jobs
            .iter()
            .enumerate()
            .filter(|(id, job)| job.state != State::Done && !self.staged(*id))
            .filter_map(|(id, job)| {
                let site = self.site(id, job);
                let mark = self.marker(id);
                let at = if job.task == Task::Nest {
                    // Follow the ramp until within reach of the entrance or already in the shelter.
                    mark.filter(|&entry| apart(entry, from) > 9. && apart(site, from) > 24.)
                        .or_else(|| self.camps[job.camp].nearest_nest(from))?
                } else if self.follows(id) {
                    mark?
                } else {
                    mark.unwrap_or(site)
                };
                let active = job.state == State::Running || self.carrying.contains(&Some(id));
                Some((active, apart(at, from), at))
            })
            .min_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.total_cmp(&b.1)))
            .map(|(_, _, at)| at)
    }

    /// How many of its jobs are done. One whose machine runs is half done.
    pub(crate) fn progress(&self) -> f64 {
        let part = |job: &Job| match job.state {
            State::Open => 0.,
            State::Running => 0.5,
            State::Done => 1.,
        };
        self.jobs.iter().map(part).sum()
    }

    /// The open jobs that want hands. With a cell in theirs there is just the one: where it goes.
    /// Supplies somebody left are opened once for everybody, so an AI commander leaves them until they are in need.
    pub(crate) fn chores(&self, seat: usize, needs: bool) -> Vec<Chore> {
        if let Some(id) = self.carrying[seat] {
            return alloc::vec![Chore::at(self.jobs[id].to, 0.)];
        }
        let open = |&(id, job): &(usize, &Job)| {
            job.state == State::Open && !self.staged(id) && !self.follows(id) && !self.carrying.contains(&Some(id))
        };
        let chore = |(_, job): (usize, &Job)| match job.task {
            Task::Machine => Some(Chore::machine([job.x, job.z], 0.)),
            Task::Station => Some(Chore::at([job.x, job.z], 0.)),
            Task::Carry => Some(Chore::at(job.cell, 0.)),
            Task::Nest => None,
        };
        let caches = self.caches.iter().filter(|cache| needs && cache.opened.is_none());
        let caches = caches.map(|cache| Chore::at([cache.x, cache.z], 10.));
        self.jobs.iter().enumerate().filter(open).filter_map(chore).chain(caches).collect()
    }

    /// A machine runs only while one of the squad stays by it.
    pub(crate) fn guard(&self) -> Option<(Point, f64)> {
        let runs = |job: &&Job| job.task == Task::Machine && job.state == State::Running;
        self.jobs.iter().find(runs).map(|job| ([job.x, job.z], super::BESIDE * 0.8))
    }

    pub(crate) fn wants(&self, run: &Run, calls: bool, needs: bool) -> bool {
        match self.offers(run) {
            Some(Use::Start(_) | Use::Station(_) | Use::Lift(_) | Use::Load(_)) => true,
            Some(Use::Open(_)) => needs,
            Some(Use::Call) => calls,
            _ => false,
        }
    }

    /// Whether these nests are somebody's to destroy, and not those of a camp best left asleep.
    pub(crate) fn condemned(&self, at: Point) -> bool {
        let open = |job: &&Job| job.task == Task::Nest && job.state == State::Open;
        self.jobs.iter().filter(open).any(|job| {
            let camp = &self.camps[job.camp];
            apart([camp.x, camp.z], at) < camp.radius()
        })
    }

    pub(super) fn span(&self) -> f64 {
        let ordinary = match self.order {
            Order::Brood => 32.,
            Order::Battery => 45.,
            Order::Convoy => 24.,
            Order::Evac => 35.,
            _ => return super::RUNS,
        };
        if self.survey.as_ref().is_some_and(|chart| chart.has(POWER)) { ordinary * 0.75 } else { ordinary }
    }

    pub(super) fn staged(&self, id: usize) -> bool {
        self.order != Order::Classic && id == 2 && self.jobs[..2].iter().any(|job| job.state != State::Done)
    }

    fn follows(&self, id: usize) -> bool {
        matches!(self.order, Order::Convoy | Order::Evac) && id == 0 && !self.detail.fallback
    }

    pub(super) fn contested(&self, run: &Run, job: &Job) -> bool {
        matches!(self.order, Order::Brood | Order::Evac)
            && run.host.iter().any(|foe| {
                foe.hp > 0.
                    && foe.t >= 0.
                    && foe.kind != Kind::Nest
                    && apart([job.x, job.z], [foe.x, foe.z]) < 9.
                    && (foe.lift - run.grade(job.x, job.z)).abs() < 3.
            })
    }

    pub(super) fn can_work(&self, id: usize, run: &Run) -> bool {
        if self.staged(id) || self.follows(id) {
            return false;
        }
        let job = &self.jobs[id];
        if job.task != Task::Station {
            return true;
        }
        let y = run.grade(job.x, job.z);
        (run.player.motion.height - y).abs() < 2.2
            && run.rifle_sight([run.player.x, run.player.y, run.player.z], [job.x, y + 0.8, job.z])
    }

    pub(super) fn station(&mut self, id: usize) {
        match (self.order, id) {
            (Order::Hunt, 2) => {
                self.jobs[id].state = State::Running;
                self.detail.retry = self.t + 2.;
                return;
            }
            // The watch log carries the alarm code. Play the tape first and a pack hears it.
            (Order::Garrison, 0) => self.wait = max(self.wait, 35.),
            (Order::Garrison, 1) if self.jobs[0].state != State::Done => self.raids.push(self.t + 3.),
            (Order::Hunt, 0 | 1) => self.raids.push(self.t + 3.),
            (Order::Roots, 2) => {
                self.travel.pause(self.t + 45.);
                self.wait = max(self.wait, 45.);
            }
            (Order::Evac, 1) => self.raids.push(self.t + 1.),
            _ => {}
        }
        self.finish(id);
    }

    /// The target is a field guardian with real clearance, or a marked Flicker on less open ground.
    /// Neither belongs to a sleeping camp. An unrelated kill never counts, even one of the same kind.
    fn hunt(&mut self, run: &mut Run) {
        if self.jobs[2].state != State::Running {
            return;
        }
        if let Some(target) = self.detail.target {
            if let Some(foe) = run.host.iter().find(|foe| foe.id == target) {
                self.detail.follow = Some([foe.x, foe.z]);
                if foe.hp <= 0. {
                    self.finish(2);
                }
            } else {
                // Removal without a confirmed death cannot pay out or strand the squad.
                self.detail.target = None;
                self.detail.follow = None;
                self.jobs[2].state = State::Open;
            }
            return;
        }
        if self.t < self.detail.retry || self.room(run) == 0 {
            return;
        }
        self.detail.retry = self.t + 0.5;
        let Some(land) = run.land.as_deref() else { return };
        let at = [self.jobs[2].x, self.jobs[2].z];
        let mut small = None;
        for _ in 0..16 {
            let Some([x, z]) = land.beside(&mut self.random, at, 13., 29.) else { continue };
            if !run.vacant(9., |other_x, other_z| apart([x, z], [other_x, other_z]))
                || run.vehicles.iter().any(|car| car.alive() && car.gap(x, z) < 3.)
                || run.host.iter().any(|foe| foe.hp > 0. && apart([x, z], [foe.x, foe.z]) < 3.)
            {
                continue;
            }
            let feet = run.grade(x, z);
            if !land.stands(x, feet, z, 0.75) || land.ceiling(x, z, 0.75, feet) < feet + 2.8 {
                continue;
            }
            if self.level >= 2 && land.stands(x, feet, z, 2.4) && land.ceiling(x, z, 2.4, feet) > feet + 5. {
                run.hatch_guardian((self.level - 1) as u8, x, z, 1.5);
                self.detail.target = run.host.last().map(|foe| foe.id);
                self.detail.follow = Some([x, z]);
                return;
            }
            small = Some([x, z]);
        }
        if let Some([x, z]) = small {
            run.hatch_flicker(Rank::Miniboss, x, z, 1.5);
            self.detail.target = run.host.last().map(|foe| foe.id);
            self.detail.follow = Some([x, z]);
        }
    }

    pub(super) fn assignment(&mut self, run: &mut Run) {
        if self.order == Order::Hunt {
            self.hunt(run);
        }
        if (!self.follows(0) && self.detail.stopped.is_none()) || self.jobs[0].state == State::Done {
            return;
        }
        let live = run.front.as_ref().and_then(|front| if self.convoy() { front.stranded() } else { front.refugee() });
        match live {
            Some((_, Some(true))) => {
                // A delayed recovery still counts until the alternate report is filed.
                self.detail.fallback = false;
                self.finish(0);
                return;
            }
            _ if self.detail.fallback => return,
            Some((at, None)) => {
                self.detail.follow = Some(at);
                // Only an attending commander, a player or an AI, can start the salvage clock. Disconnected
                // seats and soldiers on a roof cannot leave it ticking over an unattended casualty.
                let close = |body: &crate::parts::Player| {
                    apart([body.x, body.z], at) < 24. && (body.motion.height - run.grade(at[0], at[1])).abs() < 4.
                };
                if run.dead || !run.attending().iter().any(|(_, body)| close(body)) {
                    self.detail.stopped = None;
                    return;
                }
                // A blocked escort can sidestep the same obstruction indefinitely. Count only
                // progress along its surveyed route. Pushing a disabled hull never counts.
                let remaining = if self.convoy() {
                    0.
                } else {
                    run.front.as_ref().map_or(f64::INFINITY, |line| line.escort_remaining(run, at))
                };
                if !self.detail.stalled(self.t, remaining) {
                    return;
                }
            }
            None if self.t < 1. => return,
            _ => {}
        }
        self.detail.follow = None;
        self.detail.fallback = true;
    }

    pub(super) fn assignment_state(&self, out: &mut Writer<'_>, run: &Run, id: usize, job: &Job) {
        if self.order == Order::Classic {
            return;
        }
        if self.staged(id) {
            out.flag("locked", true);
        }
        if self.contested(run, job) && job.task == Task::Machine && job.state == State::Running {
            out.flag("contested", true);
        }
        if id == 0 && self.detail.fallback {
            out.flag("fallback", true);
        }
        if let Some([x, z]) = self.marker(id) {
            out.open("mark", "{");
            out.number("x", x);
            out.number("z", z);
            out.close("}");
        }
    }
}
