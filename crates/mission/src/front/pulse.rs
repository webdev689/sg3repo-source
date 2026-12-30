//! Noise wakes the district that heard it. Transit has a respite after a fight, but it
//! cannot make live guards deaf or suspend a breach, the machine, a carry or an extraction.
use super::{Aid, Front, Operation, Point, Run, State, Task, clamp, gap, max, min, threat};

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Pulse {
    pressure: f64,
    quiet_until: f64,
    busy_until: f64,
    next_lull: f64,
    last_engine: f64,
    last_blast: f64,
    phase: &'static str,
    committed: bool,
}
impl Pulse {
    pub(super) fn new(seed: u32, defense: bool) -> Self {
        Self {
            pressure: 0.,
            quiet_until: if defense { 60. } else { 17. + f64::from(seed % 16) },
            busy_until: 0.,
            next_lull: 69. + f64::from(seed % 30),
            last_engine: -2.,
            last_blast: -2.,
            phase: "quiet",
            committed: false,
        }
    }
    pub(super) const fn name(&self) -> &'static str {
        self.phase
    }
    fn notice(&mut self, t: f64, reach: f64) {
        // A single impact can be heard on more than one commander's audio path.
        let added = if reach >= 65. {
            if t - self.last_blast < 0.35 {
                return;
            }
            self.last_blast = t;
            if reach >= 90. { 0.52 } else { 0.3 }
        } else if reach < 45. {
            if t - self.last_engine < 0.75 {
                return;
            }
            self.last_engine = t;
            0.06
        } else {
            0.055
        };
        self.pressure = min(1., self.pressure + added);
        self.busy_until = max(self.busy_until, t + if reach >= 65. { 14. } else { 6. });
        if self.pressure > 0.42 {
            self.quiet_until = t;
        }
    }
}
impl Front {
    pub(super) fn casualty(&mut self) {
        self.pulse.pressure = min(1., self.pulse.pressure + 0.08);
    }
    pub(crate) fn noise(&mut self, reach: f64) {
        self.pulse.notice(self.t, reach);
    }
    pub(crate) fn patrol_scale(&self) -> f64 {
        if self.quiet() {
            return 0.;
        }
        let extra = if self.has(super::INFESTED) { 0.18 } else { 0. };
        let strain = extra + self.lost() as f64 * 0.13 + min(1., self.t / 600.) * 0.15;
        clamp(0.69 + self.region as f64 * 0.085 + self.pulse.pressure * 0.65 + strain, 0.46, 1.8)
    }
    pub(crate) fn quiet(&self) -> bool {
        self.pulse.phase == "quiet"
    }
    pub(crate) fn arrival_force(&self) -> i32 {
        self.lost().min(3) as i32
    }

    pub(super) fn command(&mut self, run: &mut Run, operation: &Operation) {
        let t = self.t;
        let engaged = run.host.iter().any(|soldier| threat(soldier) && run.nearest(soldier.x, soldier.z) < 19.);
        let committed = match operation {
            Operation::Sortie(sortie) => sortie.engaged(),
            Operation::Hold(h) => h.assault(),
            Operation::Conquest(_) | Operation::Expedition(_) => false,
        };
        let pulse = &mut self.pulse;
        pulse.pressure = max(0., pulse.pressure - if engaged { 0.0015 } else { 0.006 });
        if engaged {
            pulse.busy_until = max(pulse.busy_until, t + 3.);
        }
        if !committed && (pulse.committed || t >= pulse.next_lull) {
            pulse.next_lull = t + 68. + self.random.draw() * 38.;
            pulse.quiet_until = t + 18. + self.random.draw() * 14.;
            pulse.pressure *= 0.35;
        }
        pulse.committed = committed;
        pulse.phase = if self.evac {
            "evac"
        } else if committed || pulse.pressure > 0.72 {
            "surge"
        } else if engaged || t < pulse.busy_until {
            "contact"
        } else if t < pulse.quiet_until {
            "quiet"
        } else {
            "contact"
        };
        let quiet = self.quiet();
        let count = self.base_count();
        if count == 0 {
            return;
        }
        let quiet_route = |at: Point| quiet && run.nearest(at[0], at[1]) < 55.;
        // Each alarm can borrow one pair. Prefer the one already on that approach
        // and retain a guard at home, even if the other side has multiple alarms.
        // Losing both regular sentries must not send the two surviving wings out together.
        // Elect a guard before either an alarm or an ordinary patrol can claim them.
        let mut guards = [None; 4];
        for (home, guard) in guards.iter_mut().enumerate().take(count) {
            let station = &self.sites[home];
            if station.task != Task::Post || station.state == State::Lost {
                continue;
            }
            *guard = self
                .details
                .iter()
                .zip(&self.friends)
                .filter(|(detail, soldier)| detail.home == home && super::live(soldier))
                .min_by_key(|(detail, soldier)| {
                    (
                        soldier.hp < soldier.full * 0.3,
                        detail.wing,
                        detail.route != home,
                        gap(super::here(soldier), station.at) as u32,
                    )
                })
                .map(|(detail, _)| detail.id);
        }
        // The repair, rescue or waiting escort stays by the surveyed crossing. Once
        // the section leaves, its old road can no longer receive reinforcements.
        let static_site = |i: usize| {
            i < count
                && matches!(self.sites[i].state, State::Open | State::Held)
                && (self.sites[i].task == Task::Post || self.sites[i].state == State::Open)
        };
        let mut responders = [None; 4];
        let mut sent = [false; 4];
        for (target, station) in self.sites[..count].iter().enumerate() {
            if self.evac || !station.alarm || !static_site(target) || quiet_route(station.at) {
                continue;
            }
            let closest = self
                .details
                .iter()
                .zip(&self.friends)
                .filter(|(detail, soldier)| {
                    let base = &self.sites[detail.home];
                    detail.wing
                        && guards[detail.home] != Some(detail.id)
                        && !sent[detail.home]
                        && detail.home != target
                        && base.task == Task::Post
                        && !base.alarm
                        && base.near > 1
                        && base.state != State::Lost
                        && super::live(soldier)
                        && soldier.hp >= soldier.full * 0.4
                })
                .map(|(detail, soldier)| {
                    let distance = gap(super::here(soldier), station.at);
                    (detail, if detail.route == target { distance * 0.6 } else { distance })
                })
                .min_by(|a, b| a.1.total_cmp(&b.1));
            if let Some((detail, _)) = closest {
                responders[target] = Some(detail.home);
                sent[detail.home] = true;
            }
        }
        let mut response = None;
        for (detail, soldier) in self.details.iter_mut().zip(&self.friends) {
            if !super::live(soldier) {
                continue;
            }
            let site = &self.sites[detail.home];
            // A patrol leaves with its survivor, all of it.
            let leaves = site.task == Task::Escort && matches!(site.state, State::Moving | State::Held);
            if leaves {
                detail.route = count;
            } else if guards[detail.home] == Some(detail.id) {
                detail.route = detail.home;
            } else if site.state == State::Lost || (site.task == Task::Post && soldier.hp < soldier.full * 0.3) {
                // Withdraw to a surviving post. A casualty report is never a rally point.
                detail.route = self.sites[..count]
                    .iter()
                    .enumerate()
                    .filter(|(_, station)| station.task == Task::Post && station.state == State::Held)
                    .min_by(|(_, a), (_, b)| {
                        gap(super::here(soldier), a.at).total_cmp(&gap(super::here(soldier), b.at))
                    })
                    .map_or(if site.state == State::Lost { count } else { detail.home }, |(id, _)| id);
            } else if self.evac || site.alarm || site.near <= 1 || !detail.wing || site.task != Task::Post {
                detail.route = detail.home;
            } else if let Some(next) = responders.iter().position(|&id| id == Some(detail.home))
                && soldier.hp >= soldier.full * 0.4
            {
                if detail.route != next {
                    response = Some(self.sites[next].at);
                }
                detail.route = next;
                detail.until = t + 10.;
            } else if t >= detail.until
                || !static_site(detail.route)
                || (self.sites[detail.route].alarm && responders[detail.route] != Some(detail.home))
            {
                detail.route = detail.home;
            }
        }
        self.assign(run, &guards);
        if let Some(at) = response {
            self.report("Team checking contact. Sentry on watch", at);
        }
    }

    // Deployment is decided on the first tick. A late joiner cannot cause a fresh crew or a visible arrival.
    pub(super) fn stage_hulls(&mut self, run: &mut Run) {
        let count = self.pads.len();
        if count == 0 {
            return;
        }
        for slot in 0..2 {
            let Some((frame, stranded)) = self.roster.hull(slot) else { break };
            let index = if stranded {
                if count >= 3 { 2 } else { 0 }
            } else {
                // A terrain-blocked section leaves no fielded crew behind. A disabled
                // Broken column hull is independent and remains eligible on the next slot.
                let Some(site) = self.sites.iter().find(|site| site.task == Task::Post) else { continue };
                let Some(index) = self.pads.iter().position(|&pad| pad == site.at) else { continue };
                index
            };
            let goal = if count == 1 { self.exit } else { self.pads[(index + 1) % count] };
            let car = (0..count).find_map(|offset| {
                let pad = self.pads[(index + offset) % count];
                // Riflemen are held outside run.host. Reserve their positions and leave
                // every actual checkpoint accessible, including its flight recorder.
                let clear = |at| {
                    self.sites.iter().all(|site| gap(site.at, at) > 7.)
                        && self.friends.iter().all(|guard| gap(super::here(guard), at) > 5.)
                };
                self.motors.deploy(run, frame, self.ours, [pad, goal], clear, stranded)
            });
            if stranded && let Some(id) = car {
                self.recovery(run, id);
            }
        }
    }

    pub(super) fn dispatch(&mut self, run: &mut Run, op: &mut Operation) {
        let count = self.base_count();
        if let Some(id) = self.motors.disabled(run) {
            if let Some(station) = self.sites.iter_mut().find(|station| station.hull == Some(id)) {
                station.state = State::Open;
                station.progress = 0.;
                let pos = self.motors.pos(run, id).unwrap_or(station.at);
                station.at = pos;
                self.report("Crew stranded. Requesting repairs", pos);
            } else {
                self.recovery(run, id);
            }
        }
        // Only a recent sighting near a manned post can order an interception.
        let alert = self
            .details
            .iter()
            .zip(&self.friends)
            .filter_map(|(detail, actor)| {
                let (at, time) = detail.report?;
                let post = &self.sites[detail.home];
                (super::live(actor)
                    && post.task == Task::Post
                    && post.state != State::Lost
                    && post.near > 0
                    && self.t - time < 1.
                    && gap(post.at, at) <= 50.)
                    .then_some((post.at, at))
            })
            .next();
        let march = self
            .details
            .iter()
            .zip(&self.friends)
            .find(|(detail, soldier)| {
                detail.wing
                    && detail.watch.duty == super::duties::Duty::Respond
                    && detail.route != detail.home
                    && self.sites[detail.home].task == Task::Post
                    && detail.route < count
                    && super::live(soldier)
            })
            .map(|(detail, soldier)| (super::here(soldier), self.routes[detail.route].at));
        if let Some(text) = self.motors.orders(run, march, alert, self.evac) {
            if let Some((post, _)) = alert {
                self.report(text, post);
            } else if self.radio.is_none() {
                self.announce(text);
            }
        }
        if let Aid::Escort(id) = self.aid
            && (!self.motors.escorting(id) || self.motors.pos(run, id).is_none())
        {
            self.aid = Aid::Spent;
        }
        if count == 0 || self.t < self.next_raid || self.evac {
            return;
        }
        self.next_raid = self.t + max(17., (49. - self.region as f64 * 4.) / (0.9 + self.pulse.pressure));
        if let Operation::Sortie(sortie) = op {
            let pick = (0..count).map(|n| (n + self.raid) % count).find(|&i| {
                let site = &self.sites[i];
                site.state != State::Lost
                    && site.task == Task::Post
                    && run.nearest(site.at[0], site.at[1]) > if self.quiet() { 110. } else { 46. }
            });
            if let Some(i) = pick {
                self.raid = i + 1;
                sortie.intercept(run, self.routes[i].at, self.region, self.quiet());
            }
        }
    }
    pub(super) fn drive(&mut self, run: &mut Run, dt: f64) {
        if self.motors.active() {
            self.motors.tick(run, dt, self.quiet());
        }
        self.motors.clear_line(run, &mut self.friends, dt);
    }

    pub(crate) fn quiet_near(&self, run: &Run, at: Point) -> bool {
        self.quiet() && run.nearest(at[0], at[1]) < 70.
    }
    /// An approaching enemy toward the nearest flank. Reports never include the current player position.
    pub(crate) fn flank(&self, at: Point) -> Option<Point> {
        self.sites
            .iter()
            .filter(|station| station.near > 0 && station.state != State::Lost)
            .min_by(|a, b| gap(at, a.at).total_cmp(&gap(at, b.at)))
            .map(|station| station.at)
    }
}
