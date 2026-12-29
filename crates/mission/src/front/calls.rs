//! One call on the garrison net, drawn from real casualties, contested posts and disabled crews.
//! A missed window loses only the bonus. The actors and their regular objectives remain on the field.
use super::{Aid, Front, Operation, Point, Run, Site, State, Task, Writer, max, min};

#[derive(Clone, Copy, Debug, PartialEq)]
struct Call {
    site: usize,
    task: Task,
    ends: f64,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub(super) struct Calls {
    active: Option<Call>,
    answered: u32,
    next: f64,
    // At most twelve sites, including reports. Each gets at most one timed appeal.
    issued: u16,
}

impl Site {
    fn result(&self) -> (Point, Option<bool>) {
        (
            self.at,
            match self.state {
                State::Held => Some(true),
                State::Lost => Some(false),
                State::Moving | State::Open => None,
            },
        )
    }
}

impl Front {
    pub(super) const fn has(&self, flag: u8) -> bool {
        matches!(self.after, Some(bits) if bits & flag != 0)
    }

    pub(crate) fn battery_ready(&mut self) {
        if self.aid != Aid::Battery {
            return;
        }
        self.next_strike = self.t;
        self.announce("Battery ready. Observer standing by");
    }

    pub(crate) fn stranded(&self) -> Option<(Point, Option<bool>)> {
        self.sites.iter().find(|site| site.task == Task::Recover).map(Site::result)
    }

    pub(crate) fn refugee(&self) -> Option<(Point, Option<bool>)> {
        self.sites.iter().find(|site| matches!(site.task, Task::Rescue | Task::Escort)).map(Site::result)
    }

    pub(crate) fn escort_remaining(&self, run: &Run, at: Point) -> f64 {
        // The last route is always the way to the transmitter, even on a survey with no posts.
        run.land.as_ref().map_or(f64::INFINITY, |land| land.by_road(&self.routes[self.base_count()].road, at))
    }

    // Reaching the pad requires a walking escort. Capturing intelligence or starting a rescue is insufficient.
    pub(crate) fn engineers_rescued(&self) -> bool {
        self.after.is_some()
            && self.sites.iter().any(|site| {
                site.task == Task::Escort
                    && site.state == State::Held
                    && self.line().any(|soldier| Some(soldier.id) == site.actor)
            })
    }

    pub(super) const fn calling(&self) -> bool {
        self.calls.active.is_some()
    }

    pub(super) const fn on_air(&self) -> bool {
        self.calling() || self.strike.is_some() || self.radio.is_some()
    }

    pub(super) fn distress(&mut self, run: &Run, operation: &mut Operation) {
        if self.after.is_none() || self.evac {
            self.calls.active = None;
            return;
        }
        if let Some(call) = self.calls.active {
            let site = &self.sites[call.site];
            let won = match call.task {
                Task::Rescue => site.task == Task::Escort && site.state != State::Lost,
                _ => site.state == State::Held,
            };
            // Float accumulation can put the last valid frame a fraction past the deadline.
            if won && self.t <= call.ends + 1e-7 {
                self.calls.answered += 1;

                if let Operation::Hold(hold) = operation {
                    hold.issue_kit();
                    self.announce("Request answered. Extra repair kit");
                } else {
                    self.intel = true;
                    self.announce("Request answered. Approach intel received");
                }
            } else if site.state != State::Lost && self.t < call.ends {
                return;
            }
            self.calls.active = None;
            self.calls.next = self.t + 26.;
            return;
        }
        if self.wreck.is_some_and(|loss| !loss.landed) {
            return;
        }
        if self.t < 8. || self.t < self.calls.next || self.radio.is_some() || self.strike.is_some() {
            return;
        }
        let eligible = |(id, site): &(usize, &Site)| {
            site.state == State::Open
                && self.calls.issued & (1 << id) == 0
                && match site.task {
                    Task::Post => site.alarm && site.near > 0,
                    Task::Rescue => site.actor.is_some() && site.left >= site.task.seconds(),
                    Task::Recover => site.hull.is_some(),
                    _ => false,
                }
                && run.nearest(site.at[0], site.at[1]) < if self.quiet() { 65. } else { 125. }
        };
        let Some((id, site)) = self.sites.iter().enumerate().filter(eligible).min_by_key(|(_, site)| {
            (site.task != Task::Rescue, !site.alarm, run.nearest(site.at[0], site.at[1]) as u32)
        }) else {
            return;
        };
        let text = match site.task {
            Task::Rescue => "Engineer down. Stabilize for relief",
            Task::Recover => "Crew stranded. Cover repairs",
            _ => "Last stand. Secure the post",
        };
        self.calls.issued |= 1 << id;
        // The net may have been busy during most of a casualty's bleed-out.
        let window = if site.task == Task::Rescue { min(45., site.left) } else { 45. };
        self.calls.active = Some(Call { site: id, task: site.task, ends: self.t + window });
        self.announce(text);
    }

    pub(super) fn write_calls(&self, out: &mut Writer<'_>) {
        out.unseen(|out| {
            out.flag("watch", self.intel);
            let aid = match self.aid {
                Aid::Open => 0,
                Aid::Escort(id) => {
                    out.whole("escortCar", id);
                    1
                }
                Aid::Survivor { home, .. } => {
                    out.whole("escortHome", home as u32);
                    2
                }
                Aid::Battery => 3,
                Aid::Spent => 4,
            };
            out.whole("aid", aid);
        });
        if let Some(([x, z], until)) = self.approach {
            out.open("approach", "{");
            out.number("x", x);
            out.number("z", z);
            out.number("left", until - self.t);
            out.close("}");
        }
        if let Aid::Survivor { until, .. } = self.aid
            && self.evac
        {
            out.number("coverLeft", max(until - self.t, 0.));
        }
        let Some(flags) = self.after else { return };
        out.whole("after", u32::from(flags));
        out.flag("engineers", self.engineers_rescued());
        out.whole("answered", self.calls.answered);
        if let Some(call) = self.calls.active {
            out.open("distress", "{");
            out.whole("site", call.site as u32);
            out.number("left", (call.ends - self.t).clamp(0., 45.));
            out.close("}");
        }
    }
}
