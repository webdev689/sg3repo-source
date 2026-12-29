//! Noise wakes the district that heard it. Transit has a respite after a fight, but it
//! cannot make live guards deaf or suspend a breach, the machine, a carry or an extraction.
use super::{Front, Operation, Point, Run, State, Task, clamp, gap, max, min, threat};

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
        let controls = self.held() as f64;
        let extra = if self.has(super::INFESTED) { 0.18 } else { 0. };
        let strain = extra + self.lost() as f64 * 0.13 + min(1., self.t / 600.) * 0.15;
        clamp(0.69 + self.region as f64 * 0.085 + self.pulse.pressure * 0.65 + strain - controls * 0.105, 0.46, 1.8)
    }
    pub(crate) fn quiet(&self) -> bool {
        self.pulse.phase == "quiet"
    }
    pub(crate) fn arrival_force(&self) -> i32 {
        let losses = self.lost() as i32;
        let help = self.held() as i32;
        (losses - help - i32::from(self.has(super::INTEL))).clamp(-3, 3)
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
        // Each alarm gets a single mobile responder. Prefer the one already on that approach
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
        let mut responders = [None; 4];
        let mut sent = [false; 4];
        for (target, station) in self.sites[..count].iter().enumerate() {
            if !station.alarm || station.state == State::Lost || quiet_route(station.at) {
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
                responders[target] = Some(detail.id);
                sent[detail.home] = true;
            }
        }
        for (detail, soldier) in self.details.iter_mut().zip(&self.friends) {
            if !super::live(soldier) {
                continue;
            }
            let site = &self.sites[detail.home];
            // A patrol leaves with its survivor, all of it.
            let leaves = site.task == Task::Escort && matches!(site.state, State::Moving | State::Held);
            if leaves || (self.evac && site.state == State::Held) {
                detail.route = count;
            } else if !self.evac && guards[detail.home] == Some(detail.id) {
                detail.route = detail.home;
            } else if self.evac || site.state == State::Lost || soldier.hp < soldier.full * 0.3 {
                // Withdraw to a surviving post. A casualty report is never a rally point.
                detail.route = self.sites[..count]
                    .iter()
                    .enumerate()
                    .filter(|(_, station)| station.task == Task::Post && station.state == State::Held)
                    .min_by(|(_, a), (_, b)| {
                        gap(super::here(soldier), a.at).total_cmp(&gap(super::here(soldier), b.at))
                    })
                    .map_or(detail.home, |(id, _)| id);
            } else if site.alarm || site.near <= 1 || matches!(site.task, Task::Rescue | Task::Escort) {
                detail.route = detail.home;
            } else if let Some(next) = responders.iter().position(|&id| id == Some(detail.id)) {
                detail.route = next;
                detail.until = t + 5.;
            } else if detail.wing {
                let away = detail.route != detail.home
                    && self.sites.get(detail.route).is_some_and(|station| {
                        station.state == State::Lost || station.alarm || quiet_route(station.at)
                    });
                if away || t > detail.until {
                    // Split the two trailing files, skipping a crossing that has a responder.
                    let stride = if detail.side > 0. { count - 1 } else { 1 };
                    detail.route = (1..=count)
                        .map(|step| (detail.route + stride * step) % count)
                        .find(|&next| {
                            let station = &self.sites[next];
                            station.state != State::Lost
                                && !station.alarm
                                && !quiet_route(station.at)
                                && station.task == Task::Post
                        })
                        .unwrap_or(detail.home);
                    detail.until = t + 24. + self.random.draw() * 18.;
                }
            }
        }
    }

    pub(super) fn dispatch(&mut self, run: &mut Run, op: &mut Operation) {
        let count = self.base_count();
        if count == 0 {
            return;
        }
        if !self.evac && self.t >= self.next_car && self.deployment < 3 {
            let slot = self.deployment;
            let convoy = matches!(op, Operation::Sortie(sortie) if sortie.convoy());
            let frames = if self.region == 4 && !convoy {
                [super::Frame::Mastiff, super::Frame::Panther, super::Frame::Meerkat]
            } else {
                [super::Frame::Panther, super::Frame::Meerkat, super::Frame::Mastiff]
            };
            let index = match (slot, count) {
                (1, 3..) => 2,
                (2, 3) => 1,
                (2, 4..) => 3,
                _ => slot % count,
            };
            let stranded = (convoy && slot == 0)
                || (slot == 1 && count >= 3)
                || (slot == 0 && self.region >= 2 && self.region != 4 && !self.defense)
                || (self.defense && slot == 1);
            let goal = self.routes[(index + 1) % count].at;
            let car = (0..count).find_map(|offset| {
                let pad = self.routes[(index + offset) % count].at;
                self.motors.deploy(run, frames[slot], self.ours, pad, goal, stranded)
            });
            if stranded && let Some(id) = car {
                self.recovery(run, id);
            }
            self.deployment += 1;
            let delay = if self.defense { 18. } else { 28. + self.random.draw() * 15. };
            self.next_car = self.t + if self.has(super::ENGINEERS) { delay * 0.65 } else { delay };
        }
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
        if self.t < self.next_raid || self.evac {
            return;
        }
        self.next_raid = self.t + max(17., (49. - self.region as f64 * 4.) / (0.9 + self.pulse.pressure));
        if let Operation::Sortie(sortie) = op {
            let pick = (0..count).map(|n| (n + self.raid) % count).find(|&i| {
                let site = &self.sites[i];
                site.state != State::Lost
                    && site.task != Task::Recover
                    && site.task != Task::Rescue
                    && run.nearest(site.at[0], site.at[1]) > if self.quiet() { 110. } else { 46. }
            });
            if let Some(i) = pick {
                self.raid = i + 1;
                sortie.intercept(run, self.routes[i].at, self.region, self.quiet());
            }
        }
    }
    pub(super) fn drive(&mut self, run: &mut Run, dt: f64) {
        if !self.motors.active() {
            return self.motors.clear_line(run, &mut self.friends, dt);
        }
        let march = self
            .details
            .iter()
            .zip(&self.friends)
            .filter(|(detail, soldier)| detail.wing && super::live(soldier) && detail.route != detail.home)
            .map(|(detail, _)| self.routes[detail.route].at)
            .next();
        let escort = if self.evac && self.relief() {
            self.exit
        } else {
            self.sites
                .iter()
                .find(|station| station.state == State::Moving)
                .map(|station| station.at)
                .or(march)
                .unwrap_or_else(|| self.routes[(1 + (self.t / 34.) as usize) % self.base_count().max(1)].at)
        };
        let cover = if self.evac && self.relief() {
            self.exit
        } else {
            self.sites.iter().find(|station| station.alarm && station.state != State::Lost).map_or_else(
                || self.routes[(self.t / 38.) as usize % self.base_count().max(1)].at,
                |station| station.at,
            )
        };
        self.motors.tick(run, dt, escort, cover, self.quiet());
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
