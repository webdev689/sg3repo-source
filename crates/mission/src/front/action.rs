//! Optional orders follow real actors. Contact at a post can become a rescue, escort or lost
//! patrol's report. A survivor must walk all the way home. Nothing here can unlock Extraction.
use super::{Aid, Front, Operation, REGIONS, Run, Site, State, Task, Writer, gap, here, live, max, min, threat};
use crate::chores::Chore;
use alloc::vec::Vec;

/// How near a commander has to be, metres: to hold a post, to have a stranded crew mend its vehicle, to keep a survivor
/// walking and to start a job with their hands. The page draws them (`lineHud.ts`).
const HOLDS: f64 = 14.;
const MENDS: f64 = 7.;
const LEADS: f64 = 19.;
const STARTS: f64 = 3.2;

impl Task {
    const fn key(self) -> &'static str {
        match self {
            Self::Post => "post",
            Self::Rescue => "rescue",
            Self::Intel => "intel",
            Self::Recover => "recover",
            Self::Escort => "escort",
            Self::Nest => "nest",
        }
    }
    pub(super) const fn seconds(self) -> f64 {
        match self {
            Self::Rescue => 2.,
            Self::Escort => 1.2,
            _ => 1.,
        }
    }
}
impl Front {
    pub(crate) fn offered(&self, run: &Run) -> Option<usize> {
        if self.evac
            || run.seat >= self.hands.len()
            || run.occupied()
            || run.kneels()
            || run.laden()
            || run.hauls()
            || run.dead
            || run.operation.as_ref().is_some_and(|operation| operation.busy(run))
        {
            return None;
        }
        self.sites
            .iter()
            .enumerate()
            .filter(|(_, site)| {
                site.state == State::Open && matches!(site.task, Task::Rescue | Task::Intel | Task::Escort)
            })
            .filter(|(_, site)| {
                if run.near(site.at[0], site.at[1]) > STARTS {
                    return false;
                }
                if site.recorder {
                    let [x, z] = site.at;
                    let floor = run.soil(x, z);
                    return (floor - run.player.motion.height).abs() < 1.25
                        && run.rifle_sight([run.player.x, run.player.y, run.player.z], [x, floor + 0.32, z]);
                }
                let Some(actor) = self.friends.iter().find(|soldier| Some(soldier.id) == site.actor) else {
                    return false;
                };
                if (actor.hp > 0.) == (site.task == Task::Intel)
                    || actor.t < 0.
                    || (actor.lift - run.player.motion.height).abs() > 1.25
                {
                    return false;
                }
                run.rifle_sight([run.player.x, run.player.y, run.player.z], [actor.x, actor.lift + 0.55, actor.z])
            })
            .min_by(|(_, a), (_, b)| run.near(a.at[0], a.at[1]).total_cmp(&run.near(b.at[0], b.at[1])))
            .map(|(id, _)| id)
    }
    /// Whether E must be let go at a seat before it does more.
    pub(crate) const fn done(&self, seat: usize) -> bool {
        self.hands[seat].done()
    }
    /// The army's own requests. They can wait for the mission's work, unless they are on the way.
    pub(crate) fn chores(&self) -> Vec<Chore> {
        let wanted = |site: &&Site| !self.evac && matches!(site.state, State::Open | State::Moving);
        let chore = |site: &Site| match site.task {
            Task::Rescue | Task::Intel | Task::Escort if site.state == State::Open => Some(Chore::at(site.at, 30.)),
            Task::Escort | Task::Recover => Some(Chore::watch(site.at, 30.)),
            Task::Post if site.near > 0 => Some(Chore::watch(site.at, 40.)),
            _ => None,
        };
        self.sites.iter().filter(wanted).filter_map(chore).collect()
    }
    pub(super) fn act(&mut self, i: usize) {
        let site = &mut self.sites[i];
        match site.task {
            Task::Rescue => {
                if let Some(soldier) =
                    self.friends.iter_mut().find(|soldier| Some(soldier.id) == site.actor && soldier.hp > 0.)
                {
                    soldier.hp = soldier.full * 0.75;
                    site.task = Task::Escort;
                    site.left = 0.;
                    self.announce("Stable. Watching until you give the order");
                }
            }
            Task::Escort => {
                site.state = State::Moving;
                self.announce("Escort to the transmitter");
            }
            Task::Intel => {
                site.state = State::Held;
                site.progress = 1.;
                site.left = 0.;
                self.intel = true;
                self.announce("Intel recovered. Monitoring approaches");
            }
            _ => {}
        }
    }
    pub(super) fn recovery(&mut self, run: &Run, id: u32) {
        let Some(at) = self.motors.pos(run, id) else { return };
        let mut site = Site::at(at, Task::Recover);
        site.hull = Some(id);
        // Keep the sentry and its post. A recovery belongs to the hull, never its parking spot.
        if self.sites.len() < 12 {
            self.sites.push(site);
            self.report("Crew stranded. Requesting repairs", at);
        }
    }
    pub(super) fn update_sites(&mut self, run: &mut Run, op: &Operation) {
        let mut news = None;
        let exit = self.exit;
        let now = self.t;
        let base = self.base_count();
        let quiet = self.quiet();
        let mut local = None;
        let repair_time = if self.has(super::ENGINEERS) { 5.2 } else { 8. };
        let standing = run.attending();
        let warned = self.warn(run, op, &standing);
        for (i, site) in self.sites.iter_mut().enumerate() {
            site.covered = false;
            site.contested = false;
            site.escorted = false;
            let actor = self.friends.iter().find(|soldier| Some(soldier.id) == site.actor);
            if let Some(soldier) = actor {
                site.at = here(soldier);
            }
            site.near = self
                .details
                .iter()
                .filter(|detail| {
                    detail.home == i && self.friends.iter().any(|soldier| soldier.id == detail.id && live(soldier))
                })
                .count() as u32;
            if site.state == State::Lost {
                site.alarm = false;
                continue;
            }
            let car = site.hull.and_then(|id| self.motors.pos(run, id));
            if let Some(at) = car {
                site.at = at;
            }
            let [x, z] = site.at;
            let close = run.host.iter().filter(|soldier| {
                threat(soldier) && gap(here(soldier), site.at) < 25. && (soldier.lift - run.grade(x, z)).abs() < 6.
            });
            let danger = close.clone().any(|soldier| gap(here(soldier), site.at) < 10.);
            let alarm = warned == Some(i) || close.count() > 0;
            if !site.alarm
                && alarm
                && site.task == Task::Post
                && now > 12.
                && !self.evac
                && (!quiet || run.nearest(x, z) < 65.)
            {
                local = Some(("Patrol under fire. Need cover", site.at));
            }
            site.alarm = alarm;
            site.contested = danger;
            // A saved report lasts. A unit that dies before the call cannot report for relief.
            if site.state == State::Held {
                let present = match site.task {
                    Task::Escort => actor.is_some_and(live),
                    Task::Recover => car.is_some(),
                    Task::Post => site.near > 0,
                    _ => true,
                };
                if site.task != Task::Post {
                    site.alarm = false;
                    site.contested = false;
                }
                if present || self.evac {
                    continue;
                }
            }
            let before = site.state;
            match site.task {
                Task::Post => {
                    site.covered = standing.iter().any(|(_, body)| {
                        gap([body.x, body.z], site.at) < HOLDS && (body.motion.height - run.grade(x, z)).abs() < 2.5
                    });
                    if site.covered && !danger && site.near > 0 {
                        site.progress = min(1., site.progress + 0.25 / 8.);
                        if site.progress >= 1. {
                            site.state = State::Held;
                            news = Some(if site.near == 1 {
                                "Post secure. Sentry watching all sides"
                            } else {
                                "Post secure. Sentry and flanks in position"
                            });
                        }
                    } else {
                        site.progress = max(0., site.progress - if danger { 0.025 } else { 0.015 });
                    }
                    if now > 3. && site.near == 0 && i < base {
                        let fallen = self
                            .details
                            .iter()
                            .filter(|detail| detail.home == i)
                            .filter_map(|detail| {
                                self.friends.iter().find(|soldier| soldier.id == detail.id && soldier.hp <= 0.)
                            })
                            .min_by(|a, b| a.age.total_cmp(&b.age));
                        site.state = State::Lost;
                        if let Some(soldier) = fallen {
                            site.actor = Some(soldier.id);
                            site.at = here(soldier);
                        }
                        local = Some(("Checkpoint lost", site.at));
                    }
                }
                Task::Rescue | Task::Escort => {
                    if let Some(soldier) = actor.filter(|soldier| soldier.hp > 0.) {
                        if site.task == Task::Rescue {
                            // Their time runs from when one of the Company is near, or enemies are at them.
                            if (site.left > 0. || run.nearest(x, z) < 80. || alarm) && now > 4. {
                                if site.left == 0. {
                                    site.left = 115.;
                                    local = Some(("Wounded patrol. Need a medic", site.at));
                                }
                                site.left = max(0., site.left - 0.25);
                                if site.left == 20. {
                                    local = Some(("Wounded soldier. Twenty seconds left", site.at));
                                }
                                if site.left == 0. {
                                    site.state = State::Lost;
                                    let id = soldier.id;
                                    if let Some(hurt) = self.friends.iter_mut().find(|friend| friend.id == id) {
                                        hurt.hp = 0.;
                                        hurt.status = crate::parts::Status::Death;
                                        hurt.age = 0.;
                                        hurt.down_at = Some(run.t);
                                    }
                                }
                            }
                        } else if site.state == State::Moving {
                            site.escorted = standing.iter().any(|(_, body)| {
                                gap([body.x, body.z], site.at) < LEADS && (body.motion.height - soldier.lift).abs() < 4.
                            });
                            if site.escorted
                                && gap(here(soldier), exit) < 7.
                                && standing.iter().any(|(_, body)| {
                                    gap([body.x, body.z], exit) < 14.
                                        && (body.motion.height - run.grade(exit[0], exit[1])).abs() < 2.5
                                })
                            {
                                site.state = State::Held;
                                site.escorted = false;
                                if self.aid == Aid::Open && !self.evac {
                                    self.aid = Aid::Survivor { home: i, until: 0. };
                                    news = Some("Escort safe. 25 seconds of cover at evac");
                                } else {
                                    news = Some("Survivor reporting contacts at the pad");
                                }
                            }
                        }
                    } else if now > 2. {
                        site.state = State::Lost;
                    }
                }
                Task::Recover => {
                    if let Some(id) = site.hull {
                        if let Some(pos) = car {
                            let riders = run.gunners();
                            site.covered = standing.iter().any(|(slot, body)| {
                                !riders.iter().any(|(seat, _)| seat == slot)
                                    && gap([body.x, body.z], pos) < MENDS
                                    && (body.motion.height - run.grade(pos[0], pos[1])).abs() < 1.65
                                    // The repair target fills the last stretch of this ray.
                                    // Another hull or a wall between it and the squad still blocks.
                                    && crate::conquest::Conquest::sight_past(
                                        run,
                                        [body.x, body.y, body.z],
                                        [pos[0], run.grade(pos[0], pos[1]) + 1., pos[1]],
                                        Some(id),
                                    )
                            });
                            if site.covered && !danger {
                                site.progress = min(1., site.progress + 0.25 / repair_time);
                            } else {
                                site.progress = max(0., site.progress - 0.025);
                            }
                            if self.motors.recovered(run, id) || (site.progress >= 1. && self.motors.restart(run, id)) {
                                site.state = State::Held;
                                let target = match op {
                                    Operation::Sortie(mission) => mission.escort_to(pos),
                                    Operation::Hold(h) => h.core(),
                                    _ => exit,
                                };
                                if self.aid == Aid::Open && !self.evac && self.motors.escort(run, id, target) {
                                    self.aid = Aid::Escort(id);
                                    news = Some("Repairs complete. One escort leg marked");
                                } else {
                                    news = Some("Repairs complete. Crew on local watch");
                                }
                            }
                        } else {
                            site.state = State::Lost;
                            local = Some(("Recovery lost. Hull destroyed", site.at));
                        }
                    }
                }
                Task::Intel => {
                    if site.recorder {
                        site.left = max(0., site.left - 0.25);
                        if site.left == 0. {
                            site.state = State::Lost;
                            local = Some(("Fletcher signal lost", site.at));
                        }
                    } else if actor.is_none_or(|soldier| soldier.age > 41.) {
                        site.state = State::Lost;
                    } else if let Some(soldier) = actor {
                        site.left = max(0., 41. - soldier.age);
                    }
                }
                Task::Nest => {
                    if let Operation::Sortie(sortie) = op
                        && sortie.silenced(site.at)
                    {
                        site.state = State::Held;
                        news = Some("Nest down. Patrols thinning");
                    }
                }
            }
            if site.state == State::Held {
                site.progress = 1.;
                site.left = 0.;
            }
            if site.state == State::Lost && before != State::Lost {
                if !self.evac && matches!(self.aid, Aid::Survivor { home, .. } if home == i) {
                    self.aid = Aid::Open;
                }
                site.progress = 0.;
                site.alarm = false;
                site.contested = false;
                site.covered = false;
                if matches!(site.task, Task::Escort | Task::Rescue) {
                    local = Some(("Survivor lost", site.at));
                }
                site.left = 0.;
            }
        }
        // A casualty offers a short window to salvage the report at their actual body.
        let mut reports = Vec::new();
        for site in &self.sites {
            if site.state != State::Lost
                || site.task == Task::Intel
                || site.actor.is_none()
                || self.sites.iter().any(|body| body.task == Task::Intel && body.actor == site.actor)
            {
                continue;
            }
            if let Some(soldier) = self
                .friends
                .iter()
                .find(|soldier| Some(soldier.id) == site.actor && soldier.hp <= 0. && soldier.age < 8.)
            {
                let mut item = Site::at(here(soldier), Task::Intel);
                item.actor = Some(soldier.id);
                item.left = 41. - soldier.age;
                reports.push(item);
            }
        }
        self.sites.extend(reports.into_iter().take(12usize.saturating_sub(self.sites.len())));
        if let Some(text) = news {
            self.announce(text);
        } else if let Some((text, at)) = local {
            self.report(text, at);
        }
    }
    pub(super) fn message(&self, run: &Run) -> Option<(&'static str, f64)> {
        if let Some(mark) = self.strike
            && run.near(mark.at[0], mark.at[1]) < 70.
        {
            return Some(("Observer firing. Clear the mark", mark.left));
        }
        self.radio.and_then(|(text, left, source)| {
            source
                .is_none_or(|at| run.near(at[0], at[1]) < if self.quiet() { 65. } else { 125. })
                .then_some((text, left))
        })
    }
    pub(crate) fn write(&self, out: &mut Writer<'_>, run: &Run) {
        out.open("front", "{");
        self.motors.write(out, run);
        self.write_duties(out);
        self.write_events(out);
        self.write_calls(out);
        self.write_flight(out);
        out.number("t", self.t);
        out.text("ours", self.ours.name());
        out.text("region", REGIONS[self.region]);
        out.text("phase", self.pulse.name());
        out.whole("saved", self.held() as u32);
        out.whole("lost", self.lost() as u32);
        out.open("friends", "[");
        for soldier in &self.friends {
            crate::state::enemy(out, soldier, run.sunk(soldier), run.t);
        }
        out.close("]");
        out.open("sites", "[");
        for (id, site) in self.sites.iter().enumerate() {
            out.open("", "{");
            out.whole("id", id as u32);
            if site.recorder {
                out.flag("recorder", true);
            }
            out.number("x", site.at[0]);
            out.number("z", site.at[1]);
            out.text("kind", site.task.key());
            out.text(
                "state",
                match site.state {
                    State::Open => "open",
                    State::Held => "held",
                    State::Lost => "lost",
                    State::Moving => "moving",
                },
            );
            out.whole("near", site.near);
            out.flag("alarm", site.alarm);
            out.flag("covered", site.covered);
            out.flag("contested", site.contested);
            out.flag("escorted", site.escorted);
            out.number("left", site.left);
            out.number("progress", site.progress);
            if let Some(id) = site.hull {
                out.whole("hull", id);
            } else {
                out.null("hull");
            }
            if let Some(actor) = site.actor {
                out.whole("actor", actor);
            } else {
                out.null("actor");
            }
            out.close("}");
        }
        out.close("]");
        if let Some(i) = self.offered(run) {
            let task = self.sites[i].task;
            out.open("use", "{");
            out.text("does", task.key());
            if self.sites[i].recorder {
                out.flag("recorder", true);
            }
            out.number("held", self.hands[run.seat].held((i, task)));
            out.number("seconds", task.seconds());
            out.close("}");
        } else {
            out.null("use");
        }
        if let Some(strike) = self.strike {
            out.open("strike", "{");
            out.number("x", strike.at[0]);
            out.number("z", strike.at[1]);
            out.number("left", strike.left);
            out.number("radius", 5.5);
            out.close("}");
        } else {
            out.null("strike");
        }
        if let Some((text, left)) = self.message(run) {
            out.open("radio", "{");
            out.text("text", text);
            out.number("left", left);
            out.close("}");
        } else {
            out.null("radio");
        }
        out.close("}");
    }
}
impl Run {
    pub(crate) fn work_front(&mut self, held: bool, dt: f64) -> bool {
        if self.seat >= crate::squad::SEATS {
            return false;
        }
        let Some(mut front) = self.front.take() else { return false };
        let offered = front.offered(self);
        let mut hands = front.hands[self.seat];
        let action = offered.map(|i| (i, front.sites[i].task));
        if let Some((i, task)) = hands.work(held, || action.map(|key| (key, key.1.seconds())), dt) {
            // A second medic's unfinished press must not become a fresh escort order.
            for other in &mut front.hands {
                if other.held((i, task)) > 0. {
                    other.spend();
                }
            }
            front.act(i);
        }
        front.hands[self.seat] = hands;
        self.front = Some(front);
        offered.is_some()
    }
}
