//! Optional orders follow real actors. Contact at a post can become a rescue, escort or lost
//! patrol's report. A survivor must walk all the way home. Nothing here can unlock Extraction.
use super::{Front, Operation, REGIONS, Run, Site, State, Task, Writer, gap, here, live, max, min, threat};
use alloc::vec::Vec;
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
    const fn seconds(self) -> f64 {
        match self {
            Self::Rescue => 2.,
            Self::Escort => 1.2,
            _ => 1.,
        }
    }
}
impl Front {
    fn offered(&self, run: &Run) -> Option<usize> {
        if self.evac
            || run.seat >= self.hands.len()
            || run.occupied()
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
                if run.near(site.at[0], site.at[1]) > 3.2 {
                    return false;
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
    fn act(&mut self, i: usize) {
        let site = &mut self.sites[i];
        match site.task {
            Task::Rescue => {
                if let Some(soldier) =
                    self.friends.iter_mut().find(|soldier| Some(soldier.id) == site.actor && soldier.hp > 0.)
                {
                    soldier.hp = soldier.full * 0.75;
                    site.task = Task::Escort;
                    site.left = 0.;
                    self.announce("Survivor stable. Guide them out");
                }
            }
            Task::Escort => {
                site.state = State::Moving;
                self.announce("Escort to the transmitter");
            }
            Task::Intel => {
                site.state = State::Held;
                self.announce("Intel recovered. Patrols delayed");
            }
            _ => {}
        }
    }
    pub(super) fn recovery(&mut self, run: &Run, id: u32, index: usize) {
        let Some(at) = self.motors.pos(run, id) else { return };
        let mut site = Site::at(at, Task::Recover);
        site.hull = Some(id);
        if self.sites[index].task == Task::Recover && self.sites[index].hull.is_none() {
            self.sites[index] = site;
        } else if self.sites.len() < 9 {
            self.sites.push(site);
        }
    }
    pub(super) fn update_sites(&mut self, run: &mut Run, op: &Operation) {
        let mut news = None;
        let exit = self.exit;
        let now = self.t;
        let base = self.base_count();
        let quiet = self.quiet();
        for (i, site) in self.sites.iter_mut().enumerate() {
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
            let [x, z] = site.at;
            let close = run.host.iter().filter(|soldier| {
                threat(soldier) && gap(here(soldier), site.at) < 25. && (soldier.lift - run.grade(x, z)).abs() < 6.
            });
            let danger = close.clone().any(|soldier| gap(here(soldier), site.at) < 10.);
            let alarm = close.count() > 0;
            if !site.alarm
                && alarm
                && site.task == Task::Post
                && now > 12.
                && !self.evac
                && (!quiet || run.nearest(x, z) < 65.)
            {
                news = Some("Patrol under fire. Need cover");
            }
            site.alarm = alarm;
            // A relieved post still reports a fight. Its survivors have orders to leave during extraction.
            if site.state == State::Held && (site.task != Task::Post || site.near > 0 || self.evac) {
                if site.task != Task::Post {
                    site.alarm = false;
                }
                continue;
            }
            let before = site.state;
            match site.task {
                Task::Post => {
                    let present = run.standing().iter().any(|(_, body)| {
                        gap([body.x, body.z], site.at) < 14. && (body.motion.height - run.grade(x, z)).abs() < 2.5
                    });
                    if present && !danger && site.near > 0 {
                        site.progress = min(1., site.progress + 0.25 / 8.);
                        if site.progress >= 1. {
                            site.state = State::Held;
                            news = Some("Post secure. Relief available");
                        }
                    } else if danger {
                        site.progress = max(0., site.progress - 0.015);
                        site.resistance += 0.25;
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
                        news = Some("Checkpoint lost");
                    }
                }
                Task::Rescue | Task::Escort => {
                    if let Some(soldier) = actor.filter(|soldier| soldier.hp > 0.) {
                        if site.task == Task::Rescue {
                            // Do not count down a life the company has had no chance of reaching.
                            if (site.left > 0. || run.nearest(x, z) < 80. || alarm) && now > 4. {
                                if site.left == 0. {
                                    site.left = 115.;
                                    news = Some("Wounded patrol. Need a medic");
                                }
                                site.left = max(0., site.left - 0.25);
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
                        } else if site.state == State::Moving
                            && gap(here(soldier), exit) < 7.
                            && run.guarded(exit[0], exit[1], 14.)
                        {
                            site.state = State::Held;
                            news = Some("Escort safe. Covering the pad");
                        }
                    } else if now > 2. {
                        site.state = State::Lost;
                    }
                }
                Task::Recover => {
                    if let Some(id) = site.hull {
                        if let Some(pos) = self.motors.pos(run, id) {
                            site.at = pos;
                            let riders = run.gunners();
                            let assists = run.standing().iter().any(|(slot, body)| {
                                !riders.iter().any(|(seat, _)| seat == slot)
                                    && gap([body.x, body.z], pos) < 7.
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
                            if assists && !danger {
                                site.progress = min(1., site.progress + 0.25 / 8.);
                            } else {
                                site.progress = max(0., site.progress - 0.025);
                            }
                            if self.motors.recovered(run, id) || (site.progress >= 1. && self.motors.restart(run, id)) {
                                site.state = State::Held;
                                news = Some("Repairs complete. Crew ready");
                            }
                        } else {
                            site.state = State::Lost;
                        }
                    }
                }
                Task::Intel => {
                    if actor.is_none_or(|soldier| soldier.age > 41.) {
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
                if matches!(site.task, Task::Escort | Task::Rescue) {
                    news = Some("Survivor lost");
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
        }
    }
    pub(crate) fn write(&self, out: &mut Writer<'_>, run: &Run) {
        out.open("front", "{");
        self.motors.write(out, run);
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
            out.number("held", self.hands[run.seat].held(i));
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
        if let Some((text, left)) = self.radio {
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
        if let Some(i) = hands.work(held, || offered.map(|i| (i, front.sites[i].task.seconds())), dt) {
            front.act(i);
        }
        front.hands[self.seat] = hands;
        self.front = Some(front);
        offered.is_some()
    }
}
